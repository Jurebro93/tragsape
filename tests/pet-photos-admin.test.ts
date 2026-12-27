import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Client } from "./helpers/supabase";

/**
 * Admin → Fotografije → Za društvene mreže nad lokalnim Supabaseom: tko smije odlučivati, koje su odluke dopuštene i
 * e-mail o objavi koji ide jednom. Galerija je u `pet-gallery-admin.test.ts`. Akcije rade pravom sesijom i pravom provjerom admina; e-mail se hvata.
 */

const mocks = vi.hoisted(() => ({ sendEmail: vi.fn(), refresh: vi.fn(), session: { client: null as unknown } }));
vi.mock("next/cache", () => ({ refresh: mocks.refresh, updateTag: vi.fn(), cacheLife: vi.fn(), cacheTag: vi.fn(), revalidateTag: vi.fn() }));
vi.mock("@/server/email/send", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/server/email/send")>()),
  sendEmail: mocks.sendEmail,
}));
vi.mock("@/server/supabase/session", () => ({ createSessionClient: async () => mocks.session.client as Client }));

import { decidePetPhotoAction, markPetPhotoPostedAction } from "@/app/admin/fotografije/actions";
import { attentionItems, readAttention } from "@/lib/admin-dashboard";
import type { PetPhotoStatus } from "@/lib/pet-photos";
import { admin as adminMessages } from "@/messages/hr/admin";
import { petPhotos } from "@/messages/hr/pet-photos";
import { loadPetPhotos, parsePetPhotoStatus } from "@/server/admin/pet-photos";
import { PET_PHOTO_BUCKET, withdrawPetPhoto } from "@/server/pet-photos";
import { adminClient, anonClient, cleanupUsers, createUser, type TestUser } from "./helpers/supabase";

const admin = adminClient();
const errors = petPhotos.admin.errors;
const idle = { error: null };
const POST_URL = "https://www.facebook.com/tragsape/posts/1";
const run = crypto.randomUUID().slice(0, 8);
const created: string[] = [];
let adminUser: TestUser;
let user: TestUser;

/** Poslana fotografija koja čeka odluku; datoteke za odluke nisu potrebne. */
async function photo(petName = "Luna") {
  const id = crypto.randomUUID();
  const { data, error } = await admin
    .from("pet_photos")
    .insert({
      id,
      pet_name: petName,
      species: "macka",
      living: true,
      sentence: "Voli prozor.",
      email: `foto-admin-${run}-${created.length}@test.tragsape.local`,
      consent_text: petPhotos.form.consent,
      storage_path: id,
      width: 4,
      height: 3,
    })
    .select("id, email, withdraw_token")
    .single();
  expect(error).toBeNull();
  created.push(id);
  return data!;
}

const stored = async (id: string) =>
  (await admin.from("pet_photos").select("status, decided_at, post_url, posted_at, notified_at").eq("id", id).single()).data!;

const decide = (id: string, from: PetPhotoStatus, to: PetPhotoStatus) => decidePetPhotoAction(id, from, to, idle, new FormData());

/** Uspješna objava vodi na popis objavljenih, pa akcija završava preusmjeravanjem. */
function post(id: string, postUrl = POST_URL) {
  const form = new FormData();
  form.set("postUrl", postUrl);
  return markPetPhotoPostedAction(id, idle, form);
}
const goesToPosted = (id: string) => ({ digest: expect.stringContaining(`/admin/fotografije?stanje=posted#fotografija-${id}`) });

beforeAll(async () => {
  [adminUser, user] = await Promise.all([createUser("foto-odluke"), createUser("foto-posjetitelj")]);
  await admin.from("profiles").update({ role: "admin" }).eq("id", adminUser.id);
});

beforeEach(() => {
  mocks.sendEmail.mockReset().mockResolvedValue(true);
  mocks.refresh.mockClear();
  mocks.session.client = adminUser.client;
});

afterAll(async () => {
  for (const id of created) {
    await admin.storage.from(PET_PHOTO_BUCKET).remove(["full", "medium"].map((name) => `${id}/${name}.webp`));
    await admin.from("service_notices").delete().in("key", [`objavljena-fotografija:${id}`, `povucena-fotografija:${id}`]);
    await admin.from("pet_photos").delete().eq("id", id);
  }
  await cleanupUsers();
});

describe("tko smije odlučivati", () => {
  it("običan korisnik i posjetitelj ne mogu ni odobriti ni objaviti, i nitko ne dobiva e-mail", async () => {
    const waiting = await photo();
    const approved = await photo();
    expect(await decide(approved.id, "new", "approved")).toEqual({ error: null, done: true });

    mocks.session.client = user.client;
    await expect(decide(waiting.id, "new", "approved")).rejects.toMatchObject({ digest: expect.stringContaining("404") });
    await expect(post(approved.id)).rejects.toMatchObject({ digest: expect.stringContaining("404") });
    mocks.session.client = anonClient();
    await expect(decide(waiting.id, "new", "approved")).rejects.toMatchObject({ digest: expect.stringContaining("/prijava") });
    await expect(post(approved.id)).rejects.toMatchObject({ digest: expect.stringContaining("/prijava") });

    expect((await stored(waiting.id)).status).toBe("new");
    expect((await stored(approved.id)).status).toBe("approved");
    expect(mocks.sendEmail).not.toHaveBeenCalled();
  });
});

describe("odluke", () => {
  it("odobri, odbij i vrati; vraćena u nove nema vrijeme odluke", async () => {
    const { id } = await photo();
    await decide(id, "new", "approved");
    expect(await stored(id)).toMatchObject({ status: "approved", decided_at: expect.any(String) });
    await decide(id, "approved", "rejected");
    expect(await stored(id)).toMatchObject({ status: "rejected", decided_at: expect.any(String) });
    await decide(id, "rejected", "new");
    expect(await stored(id)).toMatchObject({ status: "new", decided_at: null });
    expect(mocks.refresh).toHaveBeenCalledTimes(3);
    expect(mocks.sendEmail).not.toHaveBeenCalled();
  });

  it("zastarjela kartica ne mijenja fotografiju koja je u međuvremenu dobila drugu odluku ili je povučena", async () => {
    const { id, withdraw_token } = await photo();
    await decide(id, "new", "approved");
    expect(await decide(id, "new", "rejected")).toEqual({ error: errors.changed });
    expect((await stored(id)).status).toBe("approved");
    await withdrawPetPhoto(withdraw_token);
    expect(await decide(id, "approved", "new")).toEqual({ error: errors.changed });
    expect(await post(id)).toEqual({ error: errors.changed });
    expect((await stored(id)).status).toBe("withdrawn");
  });

  it("objava i povlačenje ne idu gumbom za odluku, a neispravan broj ne radi ništa", async () => {
    const { id } = await photo();
    for (const [from, to] of [["new", "posted"], ["new", "withdrawn"], ["new", "new"], ["withdrawn", "new"]] as const) {
      expect(await decide(id, from, to), `${from} → ${to}`).toEqual({ error: errors.failed });
    }
    expect(await decide("nije-uuid", "new", "approved")).toEqual({ error: errors.failed });
    expect((await stored(id)).status).toBe("new");
  });
});

describe("objavljeno je", () => {
  it("sprema adresu i odmah šalje jedan e-mail s poveznicom na objavu", async () => {
    const { id, email } = await photo();
    expect(await post(id)).toEqual({ error: errors.changed });
    await decide(id, "new", "approved");
    for (const address of ["", "https://primjer.hr/objava", "http://www.facebook.com/tragsape/posts/1", "javascript:alert(1)"]) {
      expect(await post(id, address), address).toEqual({ error: errors.url });
    }
    expect(mocks.sendEmail).not.toHaveBeenCalled();

    await expect(post(id, ` ${POST_URL} `)).rejects.toMatchObject(goesToPosted(id));
    expect(await stored(id)).toMatchObject({ status: "posted", post_url: POST_URL, notified_at: expect.any(String) });
    expect(mocks.sendEmail).toHaveBeenCalledTimes(1);
    expect(mocks.sendEmail.mock.calls[0][0]).toMatchObject({ to: email, text: expect.stringContaining(POST_URL) });

    expect(await post(id)).toEqual({ error: errors.changed });
    expect(mocks.sendEmail).toHaveBeenCalledTimes(1);
  });

  it("pogrešna adresa ispravlja se vraćanjem u odobrene, a drugi e-mail ne ide", async () => {
    const { id } = await photo();
    await decide(id, "new", "approved");
    await expect(post(id)).rejects.toMatchObject(goesToPosted(id));
    expect(await decide(id, "posted", "approved")).toEqual({ error: null, done: true });
    expect(await stored(id)).toMatchObject({ status: "approved", post_url: null, posted_at: null, notified_at: expect.any(String) });
    const right = "https://www.instagram.com/p/abc/";
    await expect(post(id, right)).rejects.toMatchObject(goesToPosted(id));
    expect(await stored(id)).toMatchObject({ status: "posted", post_url: right });
    expect(mocks.sendEmail).toHaveBeenCalledTimes(1);
  });

  it("kad e-mail ne ode, objava ostaje upisana, a admin vidi da obavijest nije poslana", async () => {
    mocks.sendEmail.mockResolvedValue(false);
    const { id } = await photo();
    await decide(id, "new", "approved");
    await expect(post(id)).rejects.toMatchObject(goesToPosted(id));
    expect((await loadPetPhotos("posted")).find((item) => item.id === id)).toMatchObject({ postUrl: POST_URL, notifiedAt: null });
  });
});

describe("popis", () => {
  it("puna fotografija preuzima se pod imenom ljubimca", async () => {
    const { id } = await photo("Mr. Žućo");
    for (const name of ["full", "medium"]) {
      const { error } = await admin.storage.from(PET_PHOTO_BUCKET).upload(`${id}/${name}.webp`, new Blob(["slika"], { type: "image/webp" }));
      expect(error).toBeNull();
    }
    const listed = (await loadPetPhotos("new")).find((item) => item.id === id)!;
    const response = await fetch(listed.images!.download);
    expect(response.status).toBe(200);
    expect(response.headers.get("content-disposition")).toContain(`mr-zuco-${id.slice(0, 8)}.webp`);
  });

  it("nepoznato stanje u adresi pokazuje nove, a obavijest o novima vodi na stranicu iz izbornika", () => {
    expect([parsePetPhotoStatus(undefined), parsePetPhotoStatus("nesto"), parsePetPhotoStatus("posted")]).toEqual(["new", "new", "posted"]);
    const [item] = attentionItems(readAttention({ petPhotos: 2 }));
    expect(item).toMatchObject({ key: "photos", count: 2 });
    expect(adminMessages.nav.map((link) => link.href)).toContain(item.href.split("?")[0]);
  });
});
