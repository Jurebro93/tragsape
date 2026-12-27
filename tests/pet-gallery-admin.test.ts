import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Client } from "./helpers/supabase";

/**
 * Admin → Fotografije → Na stranici, nad lokalnim Supabaseom: tko smije skrivati i vraćati, što se bez dopuštenja
 * vlasnika ne može, zatvaranje prijava, brisanje komentara i popis onoga što čeka. E-mail se hvata.
 */

const mocks = vi.hoisted(() => ({
  sendEmail: vi.fn(),
  refresh: vi.fn(),
  updateTag: vi.fn(),
  session: { client: null as unknown },
}));
vi.mock("next/cache", () => ({ refresh: mocks.refresh, updateTag: mocks.updateTag, cacheLife: vi.fn(), cacheTag: vi.fn(), revalidateTag: vi.fn() }));
vi.mock("@/server/email/send", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/server/email/send")>()),
  sendEmail: mocks.sendEmail,
}));
vi.mock("@/server/supabase/session", () => ({ createSessionClient: async () => mocks.session.client as Client }));

import { approvePetCommentAction, decidePetPhotoAction, deletePetCommentAction, setPetPhotoVisibilityAction } from "@/app/admin/fotografije/actions";
import { attentionItems, readAttention } from "@/lib/admin-dashboard";
import { galleryPhotoPath } from "@/lib/pet-gallery";
import { petPhotos } from "@/messages/hr/pet-photos";
import { loadGalleryPhotos, loadPetPhotos, parseGalleryFilter, type GalleryFilter } from "@/server/admin/pet-photos";
import { GALLERY_TAG } from "@/server/pet-gallery";
import { withdrawPetPhoto } from "@/server/pet-photos";
import { adminClient, anonClient, cleanupUsers, createUser, type TestUser } from "./helpers/supabase";

const admin = adminClient();
const errors = petPhotos.admin.errors;
const idle = { error: null };
const done = { error: null, done: true };
const run = crypto.randomUUID().slice(0, 8);
const created: string[] = [];
let adminUser: TestUser;
let user: TestUser;

type Kind = "visible" | "hidden" | "old";

/** `old` je fotografija poslana prije galerije: dopuštenje samo za društvene mreže. `hidden` još nije pregledana. */
async function photo(kind: Kind, social = true) {
  const id = crypto.randomUUID();
  const consent = kind === "old" ? null : petPhotos.form.consent;
  const now = new Date().toISOString();
  const { data, error } = await admin
    .from("pet_photos")
    .insert({
      id,
      pet_name: "Luna",
      species: "macka",
      living: true,
      sentence: "Voli prozor.",
      email: `galerija-admin-${run}-${created.length}@test.tragsape.local`,
      consent_text: "Dopuštenje",
      gallery_consent_text: consent,
      gallery_consented_at: consent && now,
      gallery_status: kind === "old" ? "none" : kind,
      gallery_at: kind === "visible" ? now : null,
      social,
      storage_path: id,
      width: 4,
      height: 3,
    })
    .select("id, email, gallery_no, withdraw_token")
    .single();
  expect(error).toBeNull();
  created.push(id);
  return data!;
}

async function comment(photoId: string, text = "Prekrasna je.") {
  const { data, error } = await admin.from("pet_photo_comments").insert({ photo_id: photoId, author: "Ana", body: text }).select("id").single();
  expect(error).toBeNull();
  return data!.id;
}

async function report(photoId: string, commentId: string | null, visitor: string, reason = "tudja") {
  const { error } = await admin.from("pet_photo_reports").insert({ photo_id: photoId, comment_id: commentId, reason, visitor_hash: visitor });
  expect(error).toBeNull();
}

const stored = async (id: string) =>
  (await admin.from("pet_photos").select("status, gallery_status, gallery_at, gallery_reviewed_at").eq("id", id).single()).data!;
const openReports = async (id: string) =>
  (await admin.from("pet_photo_reports").select("id").eq("photo_id", id).is("closed_at", null)).data!.length;
const setStatus = (id: string, status: "visible" | "hidden") => setPetPhotoVisibilityAction(id, status, idle, new FormData());
const listed = async (filter: GalleryFilter, id: string) => (await loadGalleryPhotos(filter, 1)).photos.find((item) => item.id === id);

beforeAll(async () => {
  [adminUser, user] = await Promise.all([createUser("galerija-odluke"), createUser("galerija-posjetitelj")]);
  await admin.from("profiles").update({ role: "admin" }).eq("id", adminUser.id);
});

beforeEach(() => {
  mocks.sendEmail.mockReset().mockResolvedValue(true);
  mocks.refresh.mockClear();
  mocks.updateTag.mockClear();
  mocks.session.client = adminUser.client;
});

afterAll(async () => {
  for (const id of created) {
    await admin.from("service_notices").delete().like("key", `%:${id}`);
    await admin.from("pet_photos").delete().eq("id", id);
  }
  await cleanupUsers();
});

describe("tko smije odlučivati o galeriji", () => {
  it("običan korisnik i posjetitelj ne mogu ni sakriti fotografiju, ni vratiti ni obrisati komentar", async () => {
    const { id } = await photo("visible");
    const commentId = await comment(id);
    const attempts = [
      () => setStatus(id, "hidden"),
      () => approvePetCommentAction(commentId, idle, new FormData()),
      () => deletePetCommentAction(commentId, idle, new FormData()),
    ];
    for (const [client, digest] of [[user.client, "404"], [anonClient(), "/prijava"]] as const) {
      mocks.session.client = client;
      for (const attempt of attempts) {
        await expect(attempt()).rejects.toMatchObject({ digest: expect.stringContaining(digest) });
      }
      // Ni izravno na bazi, mimo akcija.
      expect((await client.rpc("admin_set_pet_gallery", { p_id: id, p_status: "hidden" })).error).not.toBeNull();
      expect((await client.from("pet_photo_comments").delete().eq("id", commentId).select("id")).data ?? []).toEqual([]);
    }
    expect((await stored(id)).gallery_status).toBe("visible");
    expect((await admin.from("pet_photo_comments").select("status").eq("id", commentId).single()).data).toEqual({ status: "visible" });
    expect(mocks.updateTag).not.toHaveBeenCalled();
  });
});

describe("sakrij i vrati", () => {
  it("sakrivena odmah nestaje javnosti, vraćena se opet vidi, a predmemorija galerije briše se oba puta", async () => {
    const { id, gallery_no } = await photo("visible");
    const isPublic = async () => (await anonClient().rpc("pet_gallery_photo", { p_no: gallery_no })).data!.length === 1;
    expect(await isPublic()).toBe(true);
    expect(await setStatus(id, "hidden")).toEqual(done);
    expect(await isPublic()).toBe(false);
    expect(await listed("hidden", id)).toMatchObject({ gallery: "hidden", shown: true, unreviewed: false });
    expect(await setStatus(id, "visible")).toEqual(done);
    expect(await isPublic()).toBe(true);
    expect(mocks.updateTag.mock.calls).toEqual([[GALLERY_TAG], [GALLERY_TAG]]);
    expect(mocks.refresh).toHaveBeenCalledTimes(2);
  });

  it("bez dopuštenja vlasnika admin fotografiju ne može prikazati, a povučenu ne može vratiti", async () => {
    const old = await photo("old");
    expect(await listed("all", old.id)).toMatchObject({ gallery: "none", consent: null, invitedAt: null });
    for (const status of ["visible", "hidden"] as const) {
      expect(await setStatus(old.id, status), status).toEqual({ error: errors.changed });
    }
    expect((await stored(old.id)).gallery_status).toBe("none");

    const gone = await photo("visible");
    await withdrawPetPhoto(gone.withdraw_token);
    expect(await setStatus(gone.id, "visible")).toEqual({ error: errors.changed });
    expect(await stored(gone.id)).toMatchObject({ status: "withdrawn", gallery_status: "none" });
    expect(await listed("all", gone.id)).toBeUndefined();
    expect(mocks.sendEmail).not.toHaveBeenCalled();
  });

  it("neispravan broj i nepoznato stanje ne rade ništa", async () => {
    const { id } = await photo("visible");
    expect(await setStatus("nije-uuid", "hidden")).toEqual({ error: errors.failed });
    expect(await setStatus(id, "none" as "hidden")).toEqual({ error: errors.failed });
    expect(await deletePetCommentAction("nije-uuid", idle, new FormData())).toEqual({ error: errors.failed });
    expect((await stored(id)).gallery_status).toBe("visible");
  });

  it("fotografija koja je čekala prikazuje se odlukom, a njezin vlasnik to dozna jednim e-mailom", async () => {
    const { id, email, gallery_no } = await photo("hidden");
    expect(await listed("waiting", id)).toMatchObject({ unreviewed: true, shown: false });
    expect(await setStatus(id, "visible")).toEqual(done);
    expect(await stored(id)).toMatchObject({ gallery_status: "visible", gallery_at: expect.any(String), gallery_reviewed_at: expect.any(String) });
    expect(await listed("waiting", id)).toBeUndefined();
    expect(mocks.sendEmail).toHaveBeenCalledTimes(1);
    expect(mocks.sendEmail.mock.calls[0][0]).toMatchObject({ to: email, text: expect.stringContaining(galleryPhotoPath(gallery_no)) });
    await setStatus(id, "hidden");
    await setStatus(id, "visible");
    expect(mocks.sendEmail).toHaveBeenCalledTimes(1);
  });
});

describe("prijave i komentari", () => {
  it("„u redu je” zatvara prijave fotografije, a prijave komentara ostaju", async () => {
    const { id } = await photo("visible");
    const commentId = await comment(id);
    await report(id, null, "a");
    await report(id, null, "b", "dijete");
    await report(id, null, "c");
    await report(id, commentId, "a", "drugo");
    const shown = (await listed("waiting", id))!;
    expect(shown.reports).toEqual({ total: 3, reasons: [{ reason: "tudja", count: 2 }, { reason: "dijete", count: 1 }] });
    expect(shown.comments).toMatchObject([{ id: commentId, reports: { total: 1 } }]);

    expect(await setStatus(id, "visible")).toEqual(done);
    expect(await openReports(id)).toBe(1);
    expect(await approvePetCommentAction(commentId, idle, new FormData())).toEqual(done);
    expect(await openReports(id)).toBe(0);
    expect(await listed("waiting", id)).toBeUndefined();
  });

  it("prijavljeni komentar je prvi; vraćeni se opet vidi, a obrisani nestaje s prijavama", async () => {
    const { id, gallery_no } = await photo("visible");
    const reported = await comment(id, "Kupi jeftino.");
    await comment(id);
    await report(id, reported, "a");
    await admin.from("pet_photo_comments").update({ status: "hidden" }).eq("id", reported);
    expect((await listed("all", id))!.comments.map((item) => [item.id === reported, item.hidden])).toEqual([[true, true], [false, false]]);

    const texts = async () => (await anonClient().rpc("pet_gallery_comments", { p_no: gallery_no })).data!.map((row) => row.body);
    expect(await texts()).toEqual(["Prekrasna je."]);
    await approvePetCommentAction(reported, idle, new FormData());
    expect(await texts()).toHaveLength(2);
    await report(id, reported, "b");
    expect(await deletePetCommentAction(reported, idle, new FormData())).toEqual(done);
    expect(await texts()).toEqual(["Prekrasna je."]);
    expect(await openReports(id)).toBe(0);
    expect(await deletePetCommentAction(reported, idle, new FormData())).toEqual({ error: errors.changed });
  });

  it("komentar koji je sakrio vlasnik fotografije admin ne može vratiti, samo obrisati", async () => {
    const { id } = await photo("visible");
    const commentId = await comment(id);
    await admin.from("pet_photo_comments").update({ status: "hidden", owner_hidden_at: new Date().toISOString() }).eq("id", commentId);
    expect((await listed("all", id))!.comments[0]).toMatchObject({ hidden: true, ownerHidden: true });
    expect(await approvePetCommentAction(commentId, idle, new FormData())).toEqual({ error: errors.changed });
    expect(await deletePetCommentAction(commentId, idle, new FormData())).toEqual(done);
  });
});

describe("popisi", () => {
  it("„Čekaju tebe” ima točno onoliko fotografija koliko javlja obavijest, i ona vodi onamo", async () => {
    const waiting = async () => readAttention((await adminUser.client.rpc("admin_attention")).data as never).petPhotos;
    const before = await waiting();
    const [old, hidden, reported, quiet] = [await photo("old"), await photo("hidden"), await photo("visible"), await photo("visible")];
    await report(reported.id, null, "a");
    await report(reported.id, null, "b");
    expect(await waiting()).toBe(before + 3);
    const { photos, total } = await loadGalleryPhotos("waiting", 1);
    expect(total).toBe(before + 3);
    const ids = photos.map((item) => item.id);
    expect(ids).toEqual(expect.arrayContaining([old.id, hidden.id, reported.id]));
    expect(ids).not.toContain(quiet.id);
    expect(photos.find((item) => item.id === old.id)).toMatchObject({ waitsForSocial: true });

    const [item] = attentionItems(readAttention({ petPhotos: 3 }));
    const target = new URL(item.href, "https://primjer.hr");
    expect([target.pathname, parseGalleryFilter(target.searchParams.get("prikaz")!)]).toEqual(["/admin/fotografije", "waiting"]);
  });

  it("nepoznat filtar pokazuje sve, a stranica iza zadnje je prazan popis", async () => {
    expect([parseGalleryFilter(undefined), parseGalleryFilter("nesto"), parseGalleryFilter("hidden")]).toEqual(["all", "all", "hidden"]);
    expect((await loadGalleryPhotos("all", 9999)).photos).toEqual([]);
  });

  it("za društvene mreže nudi samo fotografije čiji je vlasnik to zasebno dopustio, i druge ne može odobriti", async () => {
    const [allowed, only] = [await photo("visible"), await photo("visible", false)];
    const ids = (await loadPetPhotos("new")).map((item) => item.id);
    expect(ids).toContain(allowed.id);
    expect(ids).not.toContain(only.id);
    expect(await decidePetPhotoAction(only.id, "new", "approved", idle, new FormData())).toEqual({ error: errors.changed });
    expect((await stored(only.id)).status).toBe("new");
    // Odluka za mreže ne mijenja galeriju.
    expect(await decidePetPhotoAction(allowed.id, "new", "rejected", idle, new FormData())).toEqual(done);
    expect(await stored(allowed.id)).toMatchObject({ status: "rejected", gallery_status: "visible" });
  });
});
