import { gzipSync } from "node:zlib";
import sharp from "sharp";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Client } from "./helpers/supabase";

/**
 * „Pokaži nam svog ljubimca” nad lokalnim Supabaseom: tko smije vidjeti i mijenjati, što ruta propušta,
 * povlačenje, brisanje po rokovima i obavijesti koje se šalju jednom. E-mail se ne šalje, nego hvata. Prikaz u
 * galeriji, komentari i prijave su u `pet-gallery-db.test.ts`.
 */

const mocks = vi.hoisted(() => ({ sendEmail: vi.fn(), session: { client: null as unknown } }));
vi.mock("next/cache", () => ({ revalidateTag: vi.fn(), updateTag: vi.fn(), cacheLife: vi.fn(), cacheTag: vi.fn() }));
vi.mock("@/server/email/send", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/server/email/send")>()),
  sendEmail: mocks.sendEmail,
}));
vi.mock("@/server/supabase/session", () => ({ createSessionClient: async () => mocks.session.client as Client }));

import { POST } from "@/app/api/pokazi-ljubimca/route";
import { petGalleryEmail } from "@/messages/hr/pet-gallery-email";
import { petPhotos as t } from "@/messages/hr/pet-photos";
import { loadPetPhotos } from "@/server/admin/pet-photos";
import { MAX_UPLOAD_BYTES } from "@/server/memorials/photos";
import {
  createPetPhoto,
  notifyPosted,
  PET_PHOTO_BUCKET,
  purgePetPhotos,
  sendDuePetPhotoNotices,
  withdrawPetPhoto,
} from "@/server/pet-photos";
import { randomIp } from "./helpers/public-routes";
import type { Database } from "@/server/supabase/database.types";
import { adminClient, anonClient, cleanupUsers, createUser, type TestUser } from "./helpers/supabase";

type PetPhotoUpdate = Database["public"]["Tables"]["pet_photos"]["Update"];

const admin = adminClient();
const run = crypto.randomUUID().slice(0, 8);
const DAY = 24 * 60 * 60 * 1000;
const POST_URL = "https://www.facebook.com/tragsape/posts/1";
let adminUser: TestUser;
let user: TestUser;
let jpeg: Buffer;
let counter = 0;
/** Povučenoj fotografiji nestaje e-mail, pa se za čišćenje pamti njezin broj. */
const receivedIds: string[] = [];

const newEmail = () => `foto-${run}-${(counter += 1)}@test.tragsape.local`;

/** Zahtjev kakav šalje obrazac; `null` izostavlja polje. */
function submission(changes: Record<string, string | null> = {}, file: BlobPart | null = new Uint8Array(jpeg), ip = randomIp()): Request {
  const form = new FormData();
  const fields: Record<string, string | null> = {
    name: "Medo",
    species: "pas",
    living: "da",
    sentence: "Spava na kauču.",
    email: newEmail(),
    consent: "on",
    website: "",
    elapsedMs: "9000",
    ...changes,
  };
  for (const [key, value] of Object.entries(fields)) {
    if (value !== null) form.set(key, value);
  }
  if (file !== null) form.set("file", new File([file], "medo.jpg", { type: "image/jpeg" }));
  return new Request("http://localhost/api/pokazi-ljubimca", { method: "POST", body: form, headers: { "x-forwarded-for": ip } });
}

async function send(request: Request) {
  const response = await POST(request);
  return { status: response.status, body: await response.json() };
}

async function photoOf(email: string) {
  const { data, error } = await admin.from("pet_photos").select("*").eq("email", email);
  expect(error).toBeNull();
  return data ?? [];
}

/** Datoteke fotografije u spremniku. */
async function filesOf(id: string): Promise<string[]> {
  const { data } = await admin.storage.from(PET_PHOTO_BUCKET).list(id);
  return (data ?? []).map((file) => file.name).sort();
}

/** Primljena fotografija, i po želji u drugom stanju. */
async function received(changes: PetPhotoUpdate = {}, input: { living?: boolean; social?: boolean } = {}) {
  const email = newEmail();
  await createPetPhoto({
    petName: "Luna",
    species: "macka",
    living: input.living ?? true,
    sentence: "Voli prozor.",
    email,
    social: input.social ?? true,
    newsletter: false,
    ipHash: "sazetak",
    photo: { width: 4, height: 3, files: (["full", "medium", "thumb"] as const).map((variant) => ({ variant, data: jpeg })) },
  });
  const [row] = await photoOf(email);
  receivedIds.push(row.id);
  if (Object.keys(changes).length > 0) {
    const { error } = await admin.from("pet_photos").update(changes).eq("id", row.id);
    expect(error).toBeNull();
  }
  mocks.sendEmail.mockClear();
  return row;
}

const posted = () => {
  const now = new Date().toISOString();
  return { status: "posted", decided_at: now, post_url: POST_URL, posted_at: now };
};

/** Ono što je o galeriji imala fotografija poslana prije nje: ništa. Za rokove i odluke koje vrijede samo za takve. */
const NOT_IN_GALLERY = { gallery_status: "none", gallery_at: null, gallery_consent_text: null, gallery_consented_at: null };

const mailTo = (to: string) => mocks.sendEmail.mock.calls.map((call) => call[0]).filter((mail) => mail.to === to);

beforeAll(async () => {
  process.env.HASH_SECRET ??= "tajna-za-testove";
  [adminUser, user] = await Promise.all([createUser("foto-admin"), createUser("foto-korisnik")]);
  await admin.from("profiles").update({ role: "admin" }).eq("id", adminUser.id);
  jpeg = await sharp({ create: { width: 640, height: 480, channels: 3, background: "#C2451F" } })
    .jpeg()
    .withExif({ IFD0: { Make: "Tvornica-Mobitela" }, IFD3: { GPSLatitudeRef: "N", GPSLatitude: "45/1 48/1 0/1" } })
    .toBuffer();
});

beforeEach(() => {
  mocks.sendEmail.mockReset().mockResolvedValue(true);
  mocks.session.client = adminUser.client;
});

afterAll(async () => {
  const { data } = await admin.from("pet_photos").select("id").like("email", `foto-${run}-%`);
  for (const id of new Set([...receivedIds, ...(data ?? []).map((row) => row.id)])) {
    await admin.storage.from(PET_PHOTO_BUCKET).remove(["full", "medium", "thumb"].map((name) => `${id}/${name}.webp`));
    await admin.from("service_notices").delete().in("key", ["objavljena-fotografija", "povucena-fotografija", "u-galeriji", "nova-u-galeriji", "poziv-u-galeriju"].map((key) => `${key}:${id}`));
    await admin.from("pet_photos").delete().eq("id", id);
  }
  await admin.from("newsletter_subscribers").delete().like("email", `foto-${run}-%`);
  await cleanupUsers();
});

describe("tko smije vidjeti i mijenjati", () => {
  it("anonimni posjetitelj i običan korisnik ne vide ništa i ne mogu ništa upisati ni promijeniti", async () => {
    const row = await received();
    const anonymous = anonClient();
    expect((await anonymous.from("pet_photos").select("id")).error).not.toBeNull();
    // Prijavljeni korisnik ima ovlast na stupce zbog admina, ali mu RLS ne da nijedan redak.
    expect((await user.client.from("pet_photos").select("id")).data).toEqual([]);
    for (const client of [anonymous, user.client]) {
      const { id: _id, withdraw_token: _token, gallery_no: _no, ...copy } = row;
      expect((await client.from("pet_photos").insert({ ...copy, storage_path: crypto.randomUUID() })).error).not.toBeNull();
      expect((await client.from("pet_photos").update({ status: "rejected", decided_at: row.created_at }).eq("id", row.id).select("id")).data ?? []).toEqual([]);
      expect((await client.from("pet_photos").delete().eq("id", row.id)).error).not.toBeNull();
      expect((await client.rpc("withdraw_pet_photo", { p_token: row.withdraw_token })).error).not.toBeNull();
    }
    expect((await photoOf(row.email!))[0].status).toBe("new");
  });

  it("spremnik je privatan: sliku čita samo admin, a upisati i obrisati ne može nitko osim poslužitelja", async () => {
    const row = await received();
    const path = `${row.id}/medium.webp`;
    expect((await fetch(admin.storage.from(PET_PHOTO_BUCKET).getPublicUrl(path).data.publicUrl)).ok).toBe(false);
    for (const client of [anonClient(), user.client]) {
      expect((await client.storage.from(PET_PHOTO_BUCKET).download(path)).error).not.toBeNull();
      expect((await client.storage.from(PET_PHOTO_BUCKET).createSignedUrl(path, 60)).error).not.toBeNull();
      expect((await client.storage.from(PET_PHOTO_BUCKET).list(row.id)).data ?? []).toEqual([]);
    }
    expect((await adminUser.client.storage.from(PET_PHOTO_BUCKET).download(path)).error).toBeNull();
    for (const client of [anonClient(), user.client, adminUser.client]) {
      const upload = await client.storage.from(PET_PHOTO_BUCKET).upload(`${row.id}/nova.webp`, new Uint8Array([1]), { contentType: "image/webp" });
      expect(upload.error).not.toBeNull();
      await client.storage.from(PET_PHOTO_BUCKET).remove([path]);
    }
    expect(await filesOf(row.id)).toEqual(["full.webp", "medium.webp", "thumb.webp"]);
  });

  it("admin mijenja samo odluku, i to potpunu; povučenu fotografiju ne može vratiti", async () => {
    const row = await received();
    const change = (values: PetPhotoUpdate) =>
      adminUser.client.from("pet_photos").update(values).eq("id", row.id).select("id");
    const now = new Date().toISOString();
    expect((await adminUser.client.from("pet_photos").select("ip_hash")).error).not.toBeNull();
    for (const values of [
      { email: "netko@primjer.hr" },
      { sentence: "Druga rečenica." },
      { consent_text: "Smiješ sve." },
      { notified_at: now },
      { status: "approved" },
      { status: "posted", decided_at: now },
      { status: "posted", decided_at: now, posted_at: now, post_url: "https://primjer.hr/objava" },
      { status: "approved", decided_at: now, posted_at: now, post_url: POST_URL },
      { status: "withdrawn" },
    ]) {
      expect((await change(values)).error, JSON.stringify(values)).not.toBeNull();
    }
    expect((await adminUser.client.from("pet_photos").delete().eq("id", row.id)).error).not.toBeNull();
    expect((await change({ status: "approved", decided_at: now })).data).toHaveLength(1);
    expect((await change(posted())).data).toHaveLength(1);

    await withdrawPetPhoto(row.withdraw_token);
    expect((await change({ status: "approved", decided_at: now, post_url: null, posted_at: null })).data).toEqual([]);
  });

  it("popis za admina nosi privremene adrese slika i stranicu za povlačenje, a povučena više nema sliku", async () => {
    const row = await received();
    const listed = (await loadPetPhotos("new")).find((photo) => photo.id === row.id)!;
    expect(listed).toMatchObject({ petName: "Luna", species: "macka", living: true, sentence: "Voli prozor.", email: row.email, status: "new", consentText: `${t.form.consent}\n${t.form.social}` });
    expect(listed.withdrawPath).toBe(`/pokazi-ljubimca/povuci?kljuc=${row.withdraw_token}`);
    for (const url of Object.values(listed.images!)) {
      expect((await fetch(url)).status).toBe(200);
    }
    await withdrawPetPhoto(row.withdraw_token);
    expect((await loadPetPhotos("withdrawn")).find((photo) => photo.id === row.id)).toMatchObject({ images: null, sentence: null, email: null });
    mocks.session.client = user.client;
    expect(await loadPetPhotos("withdrawn")).toEqual([]);
  });

  it("zvono admina broji nove fotografije poslane prije galerije, a one koje se odmah vide ne čekaju ništa", async () => {
    const waiting = async () => ((await adminUser.client.rpc("admin_attention")).data as { petPhotos: number }).petPhotos;
    const before = await waiting();
    const row = await received();
    expect(await waiting()).toBe(before);
    await admin.from("pet_photos").update(NOT_IN_GALLERY).eq("id", row.id);
    expect(await waiting()).toBe(before + 1);
    await admin.from("pet_photos").update({ status: "approved", decided_at: new Date().toISOString() }).eq("id", row.id);
    expect(await waiting()).toBe(before);
  });

  it("brojač otvaranja prima galeriju i obrazac, a stranice s ključem i pojedine fotografije ne", async () => {
    for (const page of ["/pokazi-ljubimca", "/pokazi-ljubimca/objavi"]) {
      expect((await admin.rpc("count_page_view", { p_page: page })).error, page).toBeNull();
    }
    for (const page of ["/pokazi-ljubimca/povuci", "/pokazi-ljubimca/moja", "/pokazi-ljubimca/7"]) {
      expect((await admin.rpc("count_page_view", { p_page: page })).error, page).not.toBeNull();
    }
  });
});

describe("slanje fotografije", () => {
  it("sprema fotografiju bez EXIF-a i lokacije, dopuštenje s točnim tekstom, odmah je prikaže i šalje potvrdu s vlasnikovom poveznicom", async () => {
    expect((await sharp(jpeg).metadata()).exif?.toString("latin1")).toContain("Tvornica-Mobitela");
    const email = newEmail();
    expect(await send(submission({ email: ` ${email.toUpperCase()} `, name: " Đuro " }))).toEqual({ status: 200, body: { status: "sent", no: expect.any(Number) } });
    const rows = await photoOf(email);
    expect(rows).toHaveLength(1);
    const [row] = rows;
    // Bez kvačice za društvene mreže nema ni tog teksta ni tog dopuštenja.
    expect(row).toMatchObject({ gallery_status: "visible", gallery_consent_text: t.form.consent, social: false });
    expect(row).toMatchObject({
      pet_name: "Đuro", species: "pas", living: true, sentence: "Spava na kauču.", status: "new",
      consent_text: t.form.consent, storage_path: row.id, width: 640, height: 480, post_url: null, notified_at: null,
    });
    expect(Math.abs(Date.now() - Date.parse(row.consented_at))).toBeLessThan(60_000);
    expect(row.ip_hash).not.toContain("198.51");

    expect(await filesOf(row.id)).toEqual(["full.webp", "medium.webp", "thumb.webp"]);
    for (const name of ["full", "medium", "thumb"]) {
      const { data } = await admin.storage.from(PET_PHOTO_BUCKET).download(`${row.id}/${name}.webp`);
      const bytes = Buffer.from(await data!.arrayBuffer());
      const metadata = await sharp(bytes).metadata();
      expect([metadata.format, metadata.exif, metadata.xmp]).toEqual(["webp", undefined, undefined]);
      expect(bytes.toString("latin1")).not.toContain("Tvornica");
    }

    const [mail] = mailTo(email);
    expect(mail.subject).toBe(petGalleryEmail.published.subject.replace("{name}", "Đuro"));
    expect(mail.text).toContain(`/pokazi-ljubimca/${row.gallery_no}`);
    expect(mail.text).toContain(`/pokazi-ljubimca/moja?kljuc=${row.withdraw_token}`);
    // Bez kvačice za newsletter nema ni prijave.
    expect((await admin.from("newsletter_subscribers").select("id").eq("email_normalized", email)).data).toEqual([]);
  });

  it("dopuštenje za društvene mreže je zasebno i sprema se točan tekst obje kvačice", async () => {
    const email = newEmail();
    await send(submission({ email, social: "on" }));
    expect((await photoOf(email))[0]).toMatchObject({
      social: true,
      consent_text: `${t.form.consent}\n${t.form.social}`,
      gallery_consent_text: t.form.consent,
    });
    // Samo mreže, bez dopuštenja za stranicu, nije dovoljno.
    expect(await send(submission({ social: "on", consent: null }))).toEqual({ status: 400, body: { error: "consent" } });
  });

  it("robot dobiva odgovor kao uspjeh, a ništa se ne sprema", async () => {
    const robots: Array<Record<string, string | null>> = [{ website: "https://primjer.hr" }, { elapsedMs: "800" }, { elapsedMs: "brzo" }, { elapsedMs: null }];
    for (const changes of robots) {
      const email = newEmail();
      expect(await send(submission({ ...changes, email }))).toEqual({ status: 200, body: { status: "sent", no: null } });
      expect(await photoOf(email)).toEqual([]);
    }
    expect(mocks.sendEmail).not.toHaveBeenCalled();
  });

  it("svako polje ima svoju grešku, i bez dopuštenja se ništa ne sprema", async () => {
    const email = newEmail();
    const cases: Array<[Record<string, string | null>, string]> = [
      [{ name: "" }, "name"],
      [{ species: "zmaj" }, "species"],
      [{ living: null }, "living"],
      [{ living: "možda" }, "living"],
      [{ sentence: " " }, "sentence"],
      [{ sentence: "a".repeat(201) }, "sentence"],
      [{ sentence: "Više na www.primjer.hr" }, "sentence"],
      [{ email: "nije-adresa" }, "email"],
      [{ consent: null }, "consent"],
      [{ consent: "ne" }, "consent"],
    ];
    for (const [changes, error] of cases) {
      expect(await send(submission({ email, ...changes })), JSON.stringify(changes)).toEqual({ status: 400, body: { error } });
    }
    expect(await send(submission({ email }, null))).toEqual({ status: 400, body: { error: "photo" } });
    expect(await send(submission({ email }, new Uint8Array(0)))).toEqual({ status: 400, body: { error: "photo" } });
    expect(await send(submission({ email }, new TextEncoder().encode("ovo nije slika")))).toEqual({ status: 415, body: { error: "type" } });
    expect(await send(submission({ email }, new Uint8Array(12 * 1024 * 1024 + 1)))).toEqual({ status: 413, body: { error: "size" } });
    // Tijelo bez Content-Length: bajtovi se broje dok stižu, i čitanje staje na granici.
    let pulled = 0;
    const endless = new ReadableStream({
      pull(controller) {
        pulled += 1;
        controller.enqueue(new Uint8Array(1024 * 1024));
      },
    });
    const undeclared = new Request("http://localhost/api/pokazi-ljubimca", {
      method: "POST",
      headers: { "content-type": "multipart/form-data; boundary=x", "x-forwarded-for": randomIp() },
      body: endless,
      duplex: "half",
    } as RequestInit);
    expect(await send(undeclared)).toEqual({ status: 413, body: { error: "size" } });
    expect(pulled).toBeLessThan(16);
    const huge = new Request("http://localhost/api/pokazi-ljubimca", { method: "POST", headers: { "content-length": String(20 * 1024 * 1024) }, body: "x" });
    expect(await send(huge)).toEqual({ status: 413, body: { error: "size" } });
    const notForm = new Request("http://localhost/api/pokazi-ljubimca", { method: "POST", headers: { "x-forwarded-for": randomIp() }, body: "{}" });
    expect(await send(notForm)).toEqual({ status: 400, body: { error: "failed" } });
    expect(await photoOf(email)).toEqual([]);
    expect(mocks.sendEmail).not.toHaveBeenCalled();
  });

  it("SVG se ne crta ni kad se predstavi kao fotografija", async () => {
    // Ovakav SVG od jednog kilobajta crta se dulje od minute, a crtanje se ne može prekinuti.
    let nested = `<g id="a0"><rect width="4000" height="4000" filter="url(#f)"/></g>`;
    for (let level = 1; level < 8; level += 1) nested += `<g id="a${level}">${`<use href="#a${level - 1}"/>`.repeat(4)}</g>`;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="4000" height="4000"><filter id="f"><feGaussianBlur stdDeviation="200"/></filter>${nested}</svg>`;
    for (const file of [svg, `<!--ftyp-->${svg}`, `\ufeff${svg}`, gzipSync(svg)]) {
      expect(await send(submission({}, file as BlobPart))).toEqual({ status: 415, body: { error: "type" } });
    }
  });

  it("slika s golemim brojem točaka odbija se prije dekodiranja", async () => {
    const png = await sharp({ create: { width: 9000, height: 7000, channels: 3, background: "#fff" } }).png().toBuffer();
    expect(png.length).toBeLessThan(MAX_UPLOAD_BYTES);
    expect(await send(submission({}, new Uint8Array(png)))).toEqual({ status: 415, body: { error: "type" } });
  });

  it("s iste adrese prolazi pet slanja na sat, a neispravni obrasci se ne broje", async () => {
    const ip = randomIp();
    expect((await send(submission({ name: "" }, undefined, ip))).status).toBe(400);
    for (let sent = 0; sent < 5; sent += 1) {
      expect((await send(submission({}, undefined, ip))).status).toBe(200);
    }
    const email = newEmail();
    expect(await send(submission({ email }, undefined, ip))).toEqual({ status: 429, body: { error: "rate" } });
    expect(await photoOf(email)).toEqual([]);
  });

  it("na isti e-mail prolazi pet slanja dnevno, i kad se adresa napiše drukčije", async () => {
    const email = newEmail();
    for (let sent = 0; sent < 5; sent += 1) {
      expect((await send(submission({ email }))).status).toBe(200);
    }
    expect((await send(submission({ email: email.toUpperCase() }))).status).toBe(429);
    expect(await photoOf(email)).toHaveLength(5);
  });

  it("neispravni zahtjevi ne mogu bez kraja slati velika tijela", async () => {
    const ip = randomIp();
    for (let sent = 0; sent < 30; sent += 1) {
      expect((await send(submission({ name: "" }, "x", ip))).status).toBe(400);
    }
    expect((await send(submission({ name: "" }, "x", ip))).status).toBe(429);
  });

  it("kad spremanje datoteke ne uspije, ne ostaje ni redak ni datoteka, a pokušaj se ne troši", async () => {
    const silenced = vi.spyOn(console, "error").mockImplementation(() => {});
    const ip = randomIp();
    const email = newEmail();
    const before = (await admin.storage.from(PET_PHOTO_BUCKET).list("", { limit: 1000 })).data!.length;
    // Treća inačica se odbija nakon što su dvije već spremljene.
    const original = globalThis.fetch;
    const failing = vi.spyOn(globalThis, "fetch").mockImplementation((input, init) => {
      const url = String(input instanceof Request ? input.url : input);
      return url.includes("/object/pet-photos/") && url.endsWith("thumb.webp")
        ? Promise.resolve(new Response(JSON.stringify({ statusCode: "500", error: "kvar", message: "kvar" }), { status: 500 }))
        : original(input, init);
    });
    try {
      for (let sent = 0; sent < 6; sent += 1) {
        expect(await send(submission({ email }, undefined, ip))).toEqual({ status: 500, body: { error: "failed" } });
      }
    } finally {
      failing.mockRestore();
      silenced.mockRestore();
    }
    // Isti brojač u bazi: kvar je naš, pa ni šest pokušaja ne troši pet dopuštenih.
    expect(await photoOf(email)).toEqual([]);
    expect((await admin.storage.from(PET_PHOTO_BUCKET).list("", { limit: 1000 })).data!.length).toBe(before);
    expect(mocks.sendEmail).not.toHaveBeenCalled();
  });

  it("newsletter ide samo uz svoju kvačicu i traži vlastitu potvrdu", async () => {
    const email = newEmail();
    await send(submission({ email, newsletter: "on" }));
    const { data } = await admin.from("newsletter_subscribers").select("status, source, consent_text").eq("email_normalized", email).single();
    expect(data).toEqual({ status: "pending", source: "pokazi-ljubimca", consent_text: t.form.newsletter });
    expect(mailTo(email)).toHaveLength(2);
  });

  it("potvrda uz ljubimca kojeg više nema ne nudi ništa", async () => {
    const email = newEmail();
    await send(submission({ email, living: "ne" }));
    const [mail] = mailTo(email);
    expect(mail.text).not.toMatch(/livad|(?<!u)spomen|Memorijal/i);
  });

  it("vlasnik stranice dobiva dojavu za svaku fotografiju, jer se odmah vidi, bez podataka pošiljatelja", async () => {
    const email = newEmail();
    await send(submission({ email }));
    await send(submission());
    const alerts = mailTo("info@tragsape.com");
    expect(alerts).toHaveLength(2);
    expect(alerts[0].text).toContain("/admin/fotografije");
    expect(alerts[0].text).not.toContain(email);
  });
});

describe("povlačenje", () => {
  it("neobjavljena: datoteke, e-mail i rečenica nestaju odmah, a ponovljeno povlačenje je bez greške", async () => {
    const row = await received();
    expect(await withdrawPetPhoto(row.withdraw_token)).toEqual({ posted: false });
    const read = async () => (await admin.from("pet_photos").select("*").eq("id", row.id).single()).data!;
    const after = await read();
    expect(after).toMatchObject({ status: "withdrawn", email: null, sentence: null, ip_hash: null });
    expect(after.deleted_files_at).not.toBeNull();
    expect(await filesOf(row.id)).toEqual([]);
    expect(await withdrawPetPhoto(row.withdraw_token.toUpperCase())).toEqual({ posted: false });
    expect(await read()).toEqual(after);
    expect(mocks.sendEmail).not.toHaveBeenCalled();
  });

  it("objavljena: ostaje zapis o dopuštenju, a na info@ jednom stiže adresa objave", async () => {
    const row = await received(posted());
    expect(await withdrawPetPhoto(row.withdraw_token)).toEqual({ posted: true });
    expect(await withdrawPetPhoto(row.withdraw_token)).toEqual({ posted: true });
    const { data } = await admin.from("pet_photos").select("*").eq("id", row.id).single();
    expect(data).toMatchObject({ status: "withdrawn", email: row.email, sentence: null, consent_text: row.consent_text, consented_at: row.consented_at, post_url: POST_URL });
    expect(await filesOf(row.id)).toEqual([]);
    const alerts = mailTo("info@tragsape.com");
    expect(alerts).toHaveLength(1);
    expect(alerts[0].text).toContain(POST_URL);
    expect(alerts[0].text).toContain("Luna");
  });

  it("odobrena: možda je već u planu objava, pa na info@ jednom stiže dojava; za novu i odbijenu ne stiže", async () => {
    const now = new Date().toISOString();
    const approved = await received({ status: "approved", decided_at: now });
    const rejected = await received({ status: "rejected", decided_at: now });
    const fresh = await received();
    for (const row of [approved, approved, rejected, fresh]) {
      expect(await withdrawPetPhoto(row.withdraw_token)).toEqual({ posted: false });
    }
    await sendDuePetPhotoNotices();
    expect([approved, rejected, fresh].flatMap((row) => mailTo(row.email!))).toEqual([]);
    const [alert, ...others] = mailTo("info@tragsape.com");
    expect(others).toEqual([]);
    expect(alert.subject).toBe(t.email.ownerWithdrawnApproved.subject);
    expect(alert.text).toContain("/admin/fotografije?stanje=withdrawn");
    expect(alert.text).not.toContain(approved.email);
  });

  it("nepoznat ili neispravan ključ ne radi ništa", async () => {
    expect(await withdrawPetPhoto(crypto.randomUUID())).toBeNull();
    expect(await withdrawPetPhoto("' or 1=1")).toBeNull();
    expect(await withdrawPetPhoto("")).toBeNull();
  });
});

describe("obavijest o objavi", () => {
  it("stiže jednom, i kad je istodobno pozovu admin i dnevni posao", async () => {
    const row = await received(posted());
    const outcomes = await Promise.all([notifyPosted(row.id), notifyPosted(row.id), sendDuePetPhotoNotices()]);
    await notifyPosted(row.id);
    await sendDuePetPhotoNotices();
    expect(mailTo(row.email!)).toHaveLength(1);
    expect(outcomes.filter((outcome) => outcome === "sent").length).toBeLessThanOrEqual(1);
    const [mail] = mailTo(row.email!);
    expect(mail.subject).toBe(t.email.posted.subject.replace("{name}", "Luna"));
    expect(mail.html).toContain(`href="${POST_URL}"`);
    expect(mail.text).toContain(`/pokazi-ljubimca/povuci?kljuc=${row.withdraw_token}`);
    expect((await photoOf(row.email!))[0].notified_at).not.toBeNull();
  });

  it("za ljubimca kojeg više nema tekst je mirniji", async () => {
    const row = await received(posted(), { living: false });
    expect(await notifyPosted(row.id)).toBe("sent");
    expect(mailTo(row.email!)[0].text).toContain("Hvala ti što s nama dijeliš ovu uspomenu.");
  });

  it("ne šalje se za fotografiju koja nije objavljena ili je povučena", async () => {
    const waiting = await received({ status: "approved", decided_at: new Date().toISOString() });
    const withdrawn = await received(posted());
    await withdrawPetPhoto(withdrawn.withdraw_token);
    expect(await notifyPosted(waiting.id)).toBe("skipped");
    expect(await notifyPosted(withdrawn.id)).toBe("skipped");
    expect(await notifyPosted(crypto.randomUUID())).toBe("skipped");
    expect([...mailTo(waiting.email!), ...mailTo(withdrawn.email!)]).toEqual([]);
  });

  it("neposlana obavijest i dojava o povlačenju idu ponovno iz dnevnog posla", async () => {
    mocks.sendEmail.mockResolvedValue(false);
    const row = await received(posted());
    mocks.sendEmail.mockResolvedValue(false);
    const withdrawn = await received(posted());
    expect(await notifyPosted(row.id)).toBe("failed");
    expect(await withdrawPetPhoto(withdrawn.withdraw_token)).toEqual({ posted: true });
    // Razmak između pokušaja je prošao.
    const past = new Date(Date.now() - DAY).toISOString();
    const keys = [`objavljena-fotografija:${row.id}`, `povucena-fotografija:${withdrawn.id}`];
    await admin.from("service_notices").update({ failed_at: past }).in("key", keys);
    mocks.sendEmail.mockReset().mockResolvedValue(true);
    expect(await sendDuePetPhotoNotices()).toEqual({ sent: 2, failed: 0 });
    expect(mailTo(row.email!)).toHaveLength(1);
    expect(mailTo("info@tragsape.com")[0].text).toContain(POST_URL);
    expect(await sendDuePetPhotoNotices()).toEqual({ sent: 0, failed: 0 });
  });
});

describe("brisanje po rokovima", () => {
  const exists = async (id: string) => ((await admin.from("pet_photos").select("id").eq("id", id)).data ?? []).length === 1;
  const ago = (days: number) => new Date(Date.now() - days * DAY).toISOString();
  const withdrawn = async (changes: PetPhotoUpdate) => {
    const row = await received(changes);
    await withdrawPetPhoto(row.withdraw_token);
    return row;
  };

  it("odbijena nakon 30 dana i neobjavljena nakon 6 mjeseci nestaju, ostale ostaju", async () => {
    const gone = [
      await received({ ...NOT_IN_GALLERY, status: "rejected", decided_at: ago(31) }),
      await received({ ...NOT_IN_GALLERY, created_at: ago(190) }),
      await received({ ...NOT_IN_GALLERY, status: "approved", decided_at: ago(150), created_at: ago(190) }),
      // Odbijena tek nedavno, ali je kod nas predugo.
      await received({ ...NOT_IN_GALLERY, status: "rejected", decided_at: ago(5), created_at: ago(190) }),
      await withdrawn({ created_at: ago(190) }),
    ];
    const kept = [
      await received({ ...NOT_IN_GALLERY, status: "rejected", decided_at: ago(29) }),
      await received({ ...NOT_IN_GALLERY, created_at: ago(170) }),
      await received({ ...NOT_IN_GALLERY, ...posted(), created_at: ago(400) }),
    ];
    // Povučene nemaju datoteke; zapis o dopuštenju ostaje samo uz onu koja je bila objavljena.
    const records = [await withdrawn({ created_at: ago(170) }), await withdrawn({ ...posted(), created_at: ago(400) })];
    expect(await purgePetPhotos()).toEqual({ deleted: gone.length, failed: 0 });
    for (const row of gone) {
      expect([await exists(row.id), await filesOf(row.id)]).toEqual([false, []]);
    }
    for (const row of kept) {
      expect([await exists(row.id), (await filesOf(row.id)).length]).toEqual([true, 3]);
    }
    for (const row of records) {
      expect([await exists(row.id), await filesOf(row.id)]).toEqual([true, []]);
    }
    expect(await purgePetPhotos()).toEqual({ deleted: 0, failed: 0 });
  });

  it("kad spremnik ne radi, povlačenje ipak vrijedi, a datoteke obriše idući dnevni posao", async () => {
    const silenced = vi.spyOn(console, "error").mockImplementation(() => {});
    const row = await received();
    const old = await received({ ...NOT_IN_GALLERY, created_at: ago(190) });
    const original = globalThis.fetch;
    const failing = vi.spyOn(globalThis, "fetch").mockImplementation((input, init) =>
      init?.method === "DELETE" && String(input).includes("/storage/v1/")
        ? Promise.resolve(new Response(JSON.stringify({ statusCode: "500", error: "kvar", message: "kvar" }), { status: 500 }))
        : original(input, init),
    );
    try {
      expect(await withdrawPetPhoto(row.withdraw_token)).toEqual({ posted: false });
      expect(await purgePetPhotos()).toEqual({ deleted: 0, failed: 2 });
    } finally {
      failing.mockRestore();
      silenced.mockRestore();
    }
    const read = async () => (await admin.from("pet_photos").select("status, email, deleted_files_at").eq("id", row.id).single()).data;
    expect(await read()).toEqual({ status: "withdrawn", email: null, deleted_files_at: null });
    // Redak stoji dok postoje datoteke, da se brisanje može ponoviti.
    expect(await exists(old.id)).toBe(true);
    expect(await purgePetPhotos()).toEqual({ deleted: 2, failed: 0 });
    expect((await read())!.deleted_files_at).not.toBeNull();
    expect([await filesOf(row.id), await filesOf(old.id), await exists(old.id)]).toEqual([[], [], false]);
  });
});
