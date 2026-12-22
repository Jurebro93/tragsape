import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Viewer } from "@/server/auth";
import type { Client } from "./helpers/supabase";

/**
 * Prvi korak izrade i brisanje nacrta: jedan posjetitelj ne može potrošiti kvotu anonimnih prijava
 * svima, kvar prijave ne briše upisano, a nacrt smije obrisati samo vlasnik i samo dok je nacrt.
 */

const session: { viewer: Viewer | null; client: Client | null } = { viewer: null, client: null };
const mocks = vi.hoisted(() => ({ ensureViewer: vi.fn(), refresh: vi.fn(), ip: "" }));

vi.mock("next/cache", () => ({ refresh: mocks.refresh, updateTag: vi.fn(), cacheLife: vi.fn(), cacheTag: vi.fn(), revalidateTag: vi.fn() }));
vi.mock("next/navigation", () => ({
  redirect: vi.fn((url: string) => {
    throw new Error(`REDIRECT:${url}`);
  }),
}));
vi.mock("next/headers", () => ({ headers: async () => new Headers({ "x-forwarded-for": mocks.ip }), cookies: vi.fn() }));
vi.mock("@/server/auth", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/server/auth")>()),
  getViewer: vi.fn(async () => session.viewer),
  ensureViewer: mocks.ensureViewer,
}));
vi.mock("@/server/supabase/session", () => ({ createSessionClient: async () => session.client }));

import { deleteDraftAction, startDraftAction } from "@/app/izradi/actions";
import { common } from "@/messages/hr/common";
import { wizard } from "@/messages/hr/wizard";
import { actionIpHash } from "@/server/public/visitor";
import { randomIp, spendRateLimit } from "./helpers/public-routes";
import { adminClient, anonClient, cleanupUsers, createAnonymousUser, createDraft, createUser, type TestUser } from "./helpers/supabase";

process.env.HASH_SECRET ??= "tajna-za-testove";
const admin = adminClient();
const idle = { error: null };
let owner: TestUser;
let stranger: TestUser;

function as(user: { id: string; client: Client } | null, isAnonymous = false) {
  session.viewer = user ? { id: user.id, email: null, isAnonymous } : null;
  session.client = user?.client ?? anonClient();
}

function basics(): FormData {
  const data = new FormData();
  data.set("name", "Medo");
  data.set("species", "pas");
  // Odlazak poznat samo po godini, rođenje te iste godine s točnim danom.
  data.set("birth_day", "10");
  data.set("birth_month", "5");
  data.set("birth_year", "2020");
  data.set("death_year", "2020");
  return data;
}

const exists = async (id: string) => (await admin.from("memorials").select("id").eq("id", id)).data!.length === 1;

beforeAll(async () => {
  [owner, stranger] = await Promise.all([createUser("nacrt-vlasnik"), createUser("nacrt-stranac")]);
});

beforeEach(() => {
  mocks.ip = randomIp();
  mocks.ensureViewer.mockReset();
  mocks.refresh.mockClear();
});

afterAll(async () => {
  await cleanupUsers();
});

describe("prvi korak izrade", () => {
  it("nakon granice po posjetitelju ne otvara novu sesiju, a tko sesiju već ima nije ograničen", async () => {
    as(null);
    const key = `nacrt-ip:${await actionIpHash()}`;
    await spendRateLimit(key, 20);
    expect(await startDraftAction({ errors: {} }, basics())).toEqual({ errors: { form: wizard.pet.tooManyStarts } });
    expect(mocks.ensureViewer).not.toHaveBeenCalled();

    as(owner);
    await expect(startDraftAction({ errors: {} }, basics())).rejects.toThrow(/REDIRECT:\/izradi\/.+\/prica/);
    const { data } = await admin.from("memorials").select("birth_date, death_date, death_precision").eq("owner_id", owner.id).single();
    expect(data).toEqual({ birth_date: "2020-05-10", death_date: "2020-01-01", death_precision: "year" });
  });

  it("odbijena anonimna prijava daje poruku u obrascu, a ne stranicu greške", async () => {
    as(null);
    mocks.ensureViewer.mockRejectedValue(new Error("Request rate limit reached"));
    const silenced = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      expect(await startDraftAction({ errors: {} }, basics())).toEqual({ errors: { form: common.errors.generic } });
    } finally {
      silenced.mockRestore();
    }
  });
});

describe("brisanje nacrta", () => {
  it("vlasnik, i anoniman, briše svoj nacrt zajedno s datotekama; tuđi ne može nitko", async () => {
    const anonymous = await createAnonymousUser();
    const id = await createDraft(anonymous.client, "Za brisanje");
    const photoId = crypto.randomUUID();
    const path = `${id}/${photoId}`;
    const file = new Blob([new Uint8Array([82, 73, 70, 70, 0, 0, 0, 0, 87, 69, 66, 80])], { type: "image/webp" });
    expect((await admin.storage.from("memorial-media").upload(`${path}/thumb.webp`, file, { contentType: "image/webp" })).error).toBeNull();
    expect((await admin.from("memorial_photos").insert({ id: photoId, memorial_id: id, storage_path: path })).error).toBeNull();

    as(stranger);
    expect((await deleteDraftAction(id, idle, new FormData())).error).not.toBeNull();
    expect(await exists(id)).toBe(true);

    as(anonymous, true);
    expect(await deleteDraftAction(id, idle, new FormData())).toEqual({ error: null, done: true });
    expect(mocks.refresh).toHaveBeenCalled();
    expect(await exists(id)).toBe(false);
    expect((await admin.storage.from("memorial-media").list(path)).data).toEqual([]);
  });

  it("objavljen spomen, spomen koji je bio objavljen i plaćeni nacrt ne brišu se ovim putem", async () => {
    as(stranger);
    const published = await createDraft(stranger.client, "Objavljen");
    expect((await stranger.client.rpc("publish_memorial", { p_id: published })).error).toBeNull();
    const withdrawn = await createDraft(stranger.client, "Povučen");
    await stranger.client.rpc("publish_memorial", { p_id: withdrawn });
    expect((await stranger.client.rpc("unpublish_memorial", { p_id: withdrawn })).error).toBeNull();
    const paid = await createDraft(stranger.client, "Plaćen");
    await admin.from("memorials").update({ tier: "memorial" }).eq("id", paid);
    for (const id of [published, withdrawn, paid]) {
      expect((await deleteDraftAction(id, idle, new FormData())).error).not.toBeNull();
      expect(await exists(id)).toBe(true);
    }
  });
});
