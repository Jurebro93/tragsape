import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Client } from "./helpers/supabase";

/**
 * Redoslijed fotografija: mijenja ga samo tko spomen smije uređivati, javna galerija ga odmah
 * poštuje, a naslovna fotografija ostaje ona koju je vlasnik odabrao.
 */

const session: { client: Client | null } = { client: null };

vi.mock("next/cache", () => ({ refresh: vi.fn(), updateTag: vi.fn(), cacheLife: vi.fn(), cacheTag: vi.fn(), revalidateTag: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));
vi.mock("@/server/supabase/session", () => ({ createSessionClient: async () => session.client }));

import { updateTag } from "next/cache";
import { deletePhotoAction, setPhotoOrderAction } from "@/app/izradi/actions";
import { common } from "@/messages/hr/common";
import { wizard } from "@/messages/hr/wizard";
import { getPublicMemorialBySlug } from "@/server/memorials/access";
import { publishedMemorial, type TestMemorial } from "./helpers/public-routes";
import { adminClient, anonClient, cleanupUsers, createDraft, createUser, type TestUser } from "./helpers/supabase";

const admin = adminClient();
const refused = { ok: false, error: wizard.story.photos.errorOrder };
let owner: TestUser;
let member: TestUser;
let stranger: TestUser;

async function addPhotos(memorialId: string, count: number, from = 0): Promise<string[]> {
  const ids: string[] = [];
  for (let index = 0; index < count; index += 1) {
    const id = crypto.randomUUID();
    const { error } = await admin
      .from("memorial_photos")
      .insert({ id, memorial_id: memorialId, storage_path: `${memorialId}/${id}`, sort_order: from + index });
    if (error) {
      throw new Error(error.message);
    }
    ids.push(id);
  }
  return ids;
}

/** Objavljen javni Memorijal s fotografijama; prva je naslovna. */
async function gallery(count = 4): Promise<{ memorial: TestMemorial; ids: string[] }> {
  const memorial = await publishedMemorial(owner, "public", "Album");
  const { error } = await admin.from("memorials").update({ tier: "memorial" }).eq("id", memorial.id);
  expect(error).toBeNull();
  const ids = await addPhotos(memorial.id, count);
  expect((await owner.client.from("memorials").update({ cover_photo_id: ids[0] }).eq("id", memorial.id)).error).toBeNull();
  return { memorial, ids };
}

async function stored(memorialId: string) {
  const { data } = await admin
    .from("memorial_photos")
    .select("id, sort_order")
    .eq("memorial_id", memorialId)
    .order("sort_order")
    .order("created_at");
  return { ids: data!.map((row) => row.id), places: data!.map((row) => row.sort_order) };
}

beforeAll(async () => {
  [owner, member, stranger] = await Promise.all([createUser("red-vlasnik"), createUser("red-suradnik"), createUser("red-stranac")]);
});

beforeEach(() => {
  session.client = owner.client;
  vi.mocked(updateTag).mockClear();
});

afterAll(async () => {
  await cleanupUsers();
});

describe("spremanje redoslijeda", () => {
  it("javna galerija odmah ima novi redoslijed, naslovna ostaje, a osvježe se obje oznake spomena", async () => {
    const { memorial, ids } = await gallery();
    const next = [ids[2], ids[0], ids[3], ids[1]];
    expect(await setPhotoOrderAction(memorial.id, next)).toEqual({ ok: true });

    const view = await getPublicMemorialBySlug(memorial.slug);
    expect(view!.photos.map((photo) => photo.id)).toEqual(next);
    expect(view!.memorial.coverPhotoId).toBe(ids[0]);
    const tags = vi.mocked(updateTag).mock.calls.map((call) => call[0]);
    expect(tags).toEqual(expect.arrayContaining([`memorial:${memorial.id}`, `memorial-slug:${memorial.slug}`]));
  });

  it("nacrt se sprema bez osvježavanja javnih oznaka", async () => {
    const id = await createDraft(owner.client, "Nacrt");
    const [first, second] = await addPhotos(id, 2);
    expect(await setPhotoOrderAction(id, [second, first])).toEqual({ ok: true });
    expect((await stored(id)).ids).toEqual([second, first]);
    expect(updateTag).not.toHaveBeenCalled();
  });

  it("dvije fotografije s istim mjestom (istodobno učitane) dobivaju zadani redoslijed", async () => {
    const id = await createDraft(owner.client, "Isto mjesto");
    const [first] = await addPhotos(id, 1, 5);
    const [second] = await addPhotos(id, 1, 5);
    expect(await setPhotoOrderAction(id, [second, first])).toEqual({ ok: true });
    expect(await stored(id)).toEqual({ ids: [second, first], places: [0, 1] });
  });

  it("fotografija koju popis ne spominje ide na kraj, a oznake s drugog spomena se zanemaruju", async () => {
    const { memorial, ids } = await gallery(3);
    const other = await gallery(2);
    // Suradnik je dodao fotografiju dok je vlasnik slagao redoslijed.
    const [added] = await addPhotos(memorial.id, 1, 3);
    expect(await setPhotoOrderAction(memorial.id, [ids[2], other.ids[1], ids[2], ids[1], ids[0]])).toEqual({ ok: true });
    expect(await stored(memorial.id)).toEqual({ ids: [ids[2], ids[1], ids[0], added], places: [0, 1, 2, 3] });
    expect(await stored(other.memorial.id)).toEqual({ ids: other.ids, places: [0, 1] });
  });

  it("učitavanje iz starog obrasca sprema samo nove na kraj, a redoslijed promijenjen drugdje ostaje", async () => {
    const { memorial, ids } = await gallery(3);
    // Suradnik ili drugi uređaj presložio je fotografije dok je ovaj obrazac bio otvoren.
    const elsewhere = [ids[2], ids[1], ids[0]];
    expect(await setPhotoOrderAction(memorial.id, elsewhere)).toEqual({ ok: true });
    // Dvije istodobne stigle su obrnuto od odabira.
    const [second, first] = await addPhotos(memorial.id, 2, 3);
    expect(await setPhotoOrderAction(memorial.id, [first, second], true)).toEqual({ ok: true });
    expect(await stored(memorial.id)).toEqual({ ids: [...elsewhere, first, second], places: [0, 1, 2, 3, 4] });
  });

  it("neispravan popis ne dolazi do baze", async () => {
    const { memorial, ids } = await gallery(2);
    expect(await setPhotoOrderAction(memorial.id, Array.from({ length: 51 }, () => ids[0]))).toEqual(refused);
    expect(await setPhotoOrderAction(memorial.id, "nije popis" as never)).toEqual(refused);
    expect(await setPhotoOrderAction(memorial.id, ["nije-uuid"])).toEqual(refused);
    expect((await stored(memorial.id)).ids).toEqual(ids);
  });
});

describe("brisanje fotografije", () => {
  it("naslovnu nasljeđuje prva po spremljenom redoslijedu, i to je ona koju obrazac dobije natrag", async () => {
    const { memorial, ids } = await gallery(4);
    const cover = async () => (await getPublicMemorialBySlug(memorial.slug))!.memorial.coverPhotoId;
    expect(await setPhotoOrderAction(memorial.id, [ids[3], ids[0], ids[2], ids[1]])).toEqual({ ok: true });

    // Brisanje obične fotografije naslovnu ne dira.
    expect(await deletePhotoAction(memorial.id, ids[2])).toEqual({ ok: true, coverId: ids[0] });
    expect(await cover()).toBe(ids[0]);

    vi.mocked(updateTag).mockClear();
    expect(await deletePhotoAction(memorial.id, ids[0])).toEqual({ ok: true, coverId: ids[3] });
    expect(await cover()).toBe(ids[3]);
    const tags = vi.mocked(updateTag).mock.calls.map((call) => call[0]);
    expect(tags).toEqual(expect.arrayContaining([`memorial:${memorial.id}`, `memorial-slug:${memorial.slug}`, "livada", "sitemap"]));

    expect(await deletePhotoAction(memorial.id, ids[3])).toEqual({ ok: true, coverId: ids[1] });
    expect(await deletePhotoAction(memorial.id, ids[1])).toEqual({ ok: true, coverId: null });
  });

  it("tuđu fotografiju ne briše ni stranac ni vlasnik drugog spomena", async () => {
    const { memorial, ids } = await gallery(2);
    const other = await gallery(1);
    // Fotografija postoji, ali nije s tog spomena.
    expect(await deletePhotoAction(other.memorial.id, ids[0])).toEqual({ ok: false, error: common.errors.generic });
    session.client = stranger.client;
    expect(await deletePhotoAction(memorial.id, ids[0])).toEqual({ ok: false, error: common.errors.generic });
    expect((await stored(memorial.id)).ids).toEqual(ids);
    expect(updateTag).not.toHaveBeenCalled();
  });
});

describe("tko smije", () => {
  it("stranac i posjetitelj bez sesije ne mogu, ni na javnom spomenu", async () => {
    const { memorial, ids } = await gallery(3);
    const reversed = [...ids].reverse();
    session.client = stranger.client;
    expect(await setPhotoOrderAction(memorial.id, reversed)).toEqual(refused);
    session.client = anonClient();
    expect(await setPhotoOrderAction(memorial.id, reversed)).toEqual(refused);
    expect((await anonClient().rpc("set_photo_order", { p_memorial_id: memorial.id, p_photo_ids: reversed })).error).not.toBeNull();
    // Ni mimo aplikacije: funkcija radi s pravima pozivatelja.
    const direct = await stranger.client.rpc("set_photo_order", { p_memorial_id: memorial.id, p_photo_ids: reversed, p_at_end: true });
    expect(direct.data).toBe(false);
    expect((await stored(memorial.id)).ids).toEqual(ids);
    expect(updateTag).not.toHaveBeenCalled();
  });

  it("suradnik smije dok je spomen objavljen, a na povučenom nacrtu više ne", async () => {
    const { memorial, ids } = await gallery(2);
    const invited = await owner.client.rpc("invite_member", { p_memorial_id: memorial.id, p_email: member.email });
    session.client = member.client;
    // Pozivnica koja nije prihvaćena ne daje pravo.
    expect(await setPhotoOrderAction(memorial.id, [ids[1], ids[0]])).toEqual(refused);
    expect((await member.client.rpc("accept_member_invite", { p_token: invited.data as string })).error).toBeNull();
    expect(await setPhotoOrderAction(memorial.id, [ids[1], ids[0]])).toEqual({ ok: true });

    expect((await owner.client.rpc("unpublish_memorial", { p_id: memorial.id })).error).toBeNull();
    expect(await setPhotoOrderAction(memorial.id, ids)).toEqual(refused);
    expect((await stored(memorial.id)).ids).toEqual([ids[1], ids[0]]);
  });
});
