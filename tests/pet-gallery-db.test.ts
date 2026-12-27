import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Client } from "./helpers/supabase";

/**
 * Galerija ljubimaca nad lokalnim Supabaseom: što javnost smije vidjeti, tko smije što promijeniti, dopuštenje,
 * reakcije, komentari, prijave, povlačenje i poruke. Predmemorija i slanje e-maila su zamijenjeni.
 */

const mocks = vi.hoisted(() => ({ sendEmail: vi.fn(), revalidateTag: vi.fn() }));
vi.mock("next/cache", () => ({ revalidateTag: mocks.revalidateTag, updateTag: vi.fn(), cacheLife: vi.fn(), cacheTag: vi.fn() }));
vi.mock("@/server/email/send", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/server/email/send")>()),
  sendEmail: mocks.sendEmail,
}));

import { POST as postComment } from "@/app/api/pokazi-ljubimca/komentar/route";
import { GET as getList } from "@/app/api/pokazi-ljubimca/popis/route";
import { POST as postReport } from "@/app/api/pokazi-ljubimca/prijava/route";
import { POST as postReaction } from "@/app/api/pokazi-ljubimca/reakcija/route";
import { GET as getImage } from "@/app/pokazi-ljubimca/slika/[no]/[size]/route";
import { zagrebDay } from "@/lib/time";
import { petGalleryEmail as mails } from "@/messages/hr/pet-gallery-email";
import { petPhotos } from "@/messages/hr/pet-photos";
import {
  getGalleryPhoto,
  getOwnPhoto,
  hideOwnComment,
  listGallery,
  listGalleryComments,
  notifyPublished,
  PET_PHOTO_BUCKET,
  publishPhoto,
  publishToGallery,
} from "@/server/pet-gallery";
import { createPetPhoto, notifyPosted, purgePetPhotos, sendDuePetPhotoNotices, withdrawPetPhoto } from "@/server/pet-photos";
import { dailyIpHash } from "@/server/public/visitor";
import type { Database } from "@/server/supabase/database.types";
import { randomIp, spendRateLimit } from "./helpers/public-routes";
import { adminClient, anonClient, cleanupUsers, createAnonymousUser, createUser, type TestUser } from "./helpers/supabase";

type PetPhotoInsert = Database["public"]["Tables"]["pet_photos"]["Insert"];

const admin = adminClient();
const run = crypto.randomUUID().slice(0, 8);
const DAY = 24 * 60 * 60 * 1000;
const OLD_CONSENT = "Dopuštam objavu na Facebook i Instagram stranici i u oglasu.";
const ago = (days: number) => new Date(Date.now() - days * DAY).toISOString();
const startedAt = new Date().toISOString();
const created: string[] = [];
let adminUser: TestUser;
let user: TestUser;
let anonymous: Client;

/** Redak kakav je upisivao obrazac prije galerije: dopuštenje samo za društvene mreže, bez ičega o galeriji. */
async function oldPhoto(changes: Partial<PetPhotoInsert> = {}) {
  const id = crypto.randomUUID();
  const { data, error } = await admin
    .from("pet_photos")
    .insert({
      id,
      pet_name: "Luna",
      species: "macka",
      living: true,
      sentence: "Voli prozor.",
      email: `galerija-${run}-${created.length}@test.tragsape.local`,
      consent_text: OLD_CONSENT,
      storage_path: id,
      width: 4,
      height: 3,
      ip_hash: "tajni-sazetak",
      ...changes,
    })
    .select("*")
    .single();
  expect(error).toBeNull();
  created.push(id);
  return data!;
}

/** Fotografija koja je vidljiva u galeriji. */
async function visiblePhoto(changes: Partial<PetPhotoInsert> = {}) {
  const row = await oldPhoto(changes);
  expect(await publishPhoto(row.withdraw_token)).toEqual({ no: row.gallery_no, status: "visible" });
  mocks.sendEmail.mockClear();
  mocks.revalidateTag.mockClear();
  return row;
}

const stored = async (id: string) => (await admin.from("pet_photos").select("*").eq("id", id).single()).data!;
const rowsUnder = async (id: string) =>
  Promise.all(
    (["pet_photo_reactions", "pet_photo_comments", "pet_photo_reports"] as const).map(
      async (table) => (await admin.from(table).select("*", { count: "exact", head: true }).eq("photo_id", id)).count,
    ),
  );
const show = (client: Client, id: string, status = "visible") => client.rpc("admin_set_pet_gallery", { p_id: id, p_status: status });
const mailTo = (to: string) => mocks.sendEmail.mock.calls.map((call) => call[0]).filter((mail) => mail.to === to);
const image = (no: number | string, size = "thumb", headers: Record<string, string> = {}) =>
  getImage(new Request(`http://localhost/pokazi-ljubimca/slika/${no}/${size}`, { headers }), { params: Promise.resolve({ no: String(no), size }) });

function jsonRequest(body: unknown, ip = randomIp(), agent = "Preglednik"): Request {
  return new Request("http://localhost/api/pokazi-ljubimca", {
    method: "POST",
    headers: { "content-type": "application/json", "x-forwarded-for": ip, "user-agent": agent },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}
const answer = async (response: Response) => ({ status: response.status, body: await response.json() });
const comment = async (no: number, changes: Record<string, unknown> = {}, ip?: string) =>
  answer(await postComment(jsonRequest({ no, author: "Ana", text: "Prekrasna je.", website: "", elapsedMs: 9000, ...changes }, ip)));
const react = async (no: number, kind = "srce", on: unknown = true, ip?: string, agent?: string) =>
  answer(await postReaction(jsonRequest({ no, kind, on }, ip, agent)));
const report = async (no: number, commentId?: string, ip?: string, agent?: string) =>
  answer(await postReport(jsonRequest({ no, commentId, reason: "neprimjereno" }, ip, agent)));
const SENT = { status: 200, body: { status: "sent" } };

beforeAll(async () => {
  process.env.HASH_SECRET ??= "tajna-za-testove";
  [adminUser, user] = await Promise.all([createUser("galerija-admin"), createUser("galerija-korisnik")]);
  anonymous = (await createAnonymousUser()).client;
  await admin.from("profiles").update({ role: "admin" }).eq("id", adminUser.id);
});

beforeEach(async () => {
  mocks.sendEmail.mockReset().mockResolvedValue(true);
  mocks.revalidateTag.mockClear();
  await admin.from("service_notices").delete().eq("key", `komentari-galerije:${zagrebDay()}`);
});

afterAll(async () => {
  // Povlačenje briše i prijave, pa se njihove dojave čiste po vremenu, a ne po oznaci.
  await admin.from("service_notices").delete().like("key", "prijava-galerije:%").gte("claimed_at", startedAt);
  for (const id of created) {
    const keys = ["u-galeriji", "ceka-galeriju", "nova-u-galeriji", "poziv-u-galeriju", "objavljena-fotografija", "povucena-fotografija"];
    await admin.from("service_notices").delete().in("key", keys.map((key) => `${key}:${id}`));
    await admin.storage.from(PET_PHOTO_BUCKET).remove(["full", "medium", "thumb"].map((name) => `${id}/${name}.webp`));
    await admin.from("pet_photos").delete().eq("id", id);
  }
  await admin.from("service_notices").delete().eq("key", `komentari-galerije:${zagrebDay()}`);
  await cleanupUsers();
});

describe("što javnost vidi", () => {
  it("javne funkcije vraćaju samo javne stupce: bez e-maila, ključa, sažetka adrese i interne oznake", async () => {
    const row = await visiblePhoto();
    expect((await comment(row.gallery_no)).status).toBe(200);
    for (const client of [anonClient(), anonymous, user.client]) {
      const [list, one, comments] = await Promise.all([
        client.rpc("pet_gallery", {}),
        client.rpc("pet_gallery_photo", { p_no: row.gallery_no }),
        client.rpc("pet_gallery_comments", { p_no: row.gallery_no }),
      ]);
      const listed = list.data!.find((photo) => photo.gallery_no === row.gallery_no)!;
      expect(listed).toEqual(one.data![0]);
      expect(Object.keys(listed).sort()).toEqual([
        "comments", "gallery_at", "gallery_no", "height", "living", "pet_name", "sapa", "sentence", "species", "srce", "width", "zagrljaj",
      ]);
      expect(Object.keys(comments.data![0]).sort()).toEqual(["author", "body", "created_at", "id"]);
      const answers = JSON.stringify([list.data, one.data, comments.data]);
      for (const secret of [row.email!, row.withdraw_token, row.id, "tajni-sazetak", "@test.tragsape"]) {
        expect(answers).not.toContain(secret);
      }
    }
  });

  it("posjetitelj i običan korisnik ne mogu ništa čitati ni pisati izravno, ni zvati funkcije poslužitelja i admina", async () => {
    const row = await visiblePhoto();
    const { body } = await comment(row.gallery_no);
    await report(row.gallery_no);
    await react(row.gallery_no);
    for (const client of [anonClient(), anonymous, user.client]) {
      for (const table of ["pet_photos", "pet_photo_comments"] as const) {
        expect((await client.from(table).select("id")).data ?? [], table).toEqual([]);
      }
      expect((await client.from("pet_photos").select("email, withdraw_token")).data ?? []).toEqual([]);
      expect((await client.from("pet_photo_reports").select("id")).data ?? []).toEqual([]);
      expect((await client.from("pet_photo_reactions").select("kind")).data ?? []).toEqual([]);

      const under = { photo_id: row.id };
      expect((await client.from("pet_photo_comments").insert({ ...under, author: "Ana", body: "Mimo rute" })).error).not.toBeNull();
      expect((await client.from("pet_photo_reactions").insert({ ...under, kind: "srce", visitor_hash: "x" })).error).not.toBeNull();
      expect((await client.from("pet_photo_reports").insert({ ...under, reason: "drugo", visitor_hash: "x" })).error).not.toBeNull();
      expect((await client.from("pet_photo_comments").update({ status: "hidden" }).eq("photo_id", row.id)).error).not.toBeNull();
      expect((await client.from("pet_photos").update({ gallery_status: "hidden" }).eq("id", row.id)).error).not.toBeNull();
      await client.from("pet_photo_comments").delete().eq("photo_id", row.id);

      const calls = [
        client.rpc("publish_pet_photo", { p_token: row.withdraw_token, p_consent: "x", p_daily_max: 100 }),
        client.rpc("set_pet_photo_reaction", { p_no: row.gallery_no, p_kind: "srce", p_visitor: "x", p_on: true }),
        client.rpc("add_pet_photo_comment", { p_no: row.gallery_no, p_author: "Ana", p_body: "x" }),
        client.rpc("report_pet_photo", { p_no: row.gallery_no, p_reason: "drugo", p_visitor: "x", p_hide_at: 1 }),
        client.rpc("hide_own_pet_comment", { p_token: row.withdraw_token, p_comment: body.comment.id }),
        client.rpc("withdraw_pet_photo", { p_token: row.withdraw_token }),
        show(client, row.id, "hidden"),
        client.rpc("admin_set_pet_comment", { p_id: body.comment.id, p_status: "hidden" }),
      ];
      for (const [index, call] of calls.entries()) {
        expect((await call).error, `funkcija ${index}`).not.toBeNull();
      }
    }
    expect((await stored(row.id)).gallery_status).toBe("visible");
    expect(await rowsUnder(row.id)).toEqual([1, 1, 1]);
  });

  it("admin čita komentare i prijave i briše komentar, ali sažetak posjetitelja ne vidi", async () => {
    const row = await visiblePhoto();
    const { body } = await comment(row.gallery_no);
    await report(row.gallery_no, body.comment.id);
    const reports = await adminUser.client.from("pet_photo_reports").select("comment_id, reason, closed_at").eq("photo_id", row.id);
    expect(reports.data).toEqual([{ comment_id: body.comment.id, reason: "neprimjereno", closed_at: null }]);
    expect((await adminUser.client.from("pet_photo_reports").select("visitor_hash")).error).not.toBeNull();
    expect((await adminUser.client.from("pet_photo_reactions").select("visitor_hash")).error).not.toBeNull();
    expect((await adminUser.client.from("pet_photo_comments").update({ body: "Prepravljeno" }).eq("id", body.comment.id)).error).not.toBeNull();
    expect((await adminUser.client.from("pet_photo_comments").delete().eq("id", body.comment.id).select("id")).data).toHaveLength(1);
    expect(await rowsUnder(row.id)).toEqual([0, 0, 0]);
  });

  it("popis ide od najnovije, i nastavlja se i kad je zadnja prikazana u međuvremenu povučena", async () => {
    const [first, second, third] = [await visiblePhoto(), await visiblePhoto(), await visiblePhoto()];
    const ours = (photos: Array<{ no: number }>) => photos.map((photo) => photo.no).filter((no) => no >= first.gallery_no);
    const after = async (no: number) => {
      const response = await getList(new Request(`http://localhost/api/pokazi-ljubimca/popis?prije=${no}`));
      expect(response.headers.get("cache-control")).toBe("no-store");
      return ours((await response.json()).photos);
    };
    expect(ours(await listGallery(null)).slice(0, 3)).toEqual([third, second, first].map((row) => row.gallery_no));
    expect(await after(third.gallery_no)).toEqual([second.gallery_no, first.gallery_no]);
    await withdrawPetPhoto(second.withdraw_token);
    expect(await after(second.gallery_no)).toEqual([first.gallery_no]);
    expect((await getList(new Request("http://localhost/api/pokazi-ljubimca/popis?prije=0"))).status).toBe(400);
  });
});

describe("dopuštenje za stranicu", () => {
  it("stara fotografija bez dopuštenja nije javna, ni kad je admin ili poslužitelj pokuša prikazati", async () => {
    const row = await oldPhoto({ status: "approved", decided_at: ago(1) });
    expect(row).toMatchObject({ gallery_status: "none", gallery_at: null, gallery_consent_text: null, social: true });
    for (const status of ["visible", "hidden"]) {
      expect(await show(adminUser.client, row.id, status)).toMatchObject({ data: false, error: null });
    }
    const now = new Date().toISOString();
    for (const client of [admin, adminUser.client]) {
      for (const status of ["visible", "hidden"]) {
        expect((await client.from("pet_photos").update({ gallery_status: status, gallery_at: now }).eq("id", row.id)).error).not.toBeNull();
      }
    }
    expect((await stored(row.id)).gallery_status).toBe("none");
    expect(await getGalleryPhoto(row.gallery_no)).toBeNull();
    expect((await listGallery(null)).map((photo) => photo.no)).not.toContain(row.gallery_no);
    expect((await image(row.gallery_no)).status).toBe(404);
    expect((await comment(row.gallery_no)).body).toEqual({ error: "missing" });
    expect((await react(row.gallery_no)).body).toEqual({ error: "missing" });
    expect((await report(row.gallery_no)).body).toEqual({ error: "missing" });
    expect(await getOwnPhoto(row.withdraw_token)).toMatchObject({ status: "none", withdrawn: false, comments: [] });
  });

  it("objavi je tek njezin vlasnik svojim ključem, i uz nju ostaje točan tekst koji je prihvatio", async () => {
    const row = await oldPhoto();
    expect(await publishToGallery(crypto.randomUUID())).toBeNull();
    expect(await publishToGallery("' or 1=1")).toBeNull();
    expect(await publishToGallery(row.withdraw_token)).toEqual({ no: row.gallery_no, status: "visible" });
    const after = await stored(row.id);
    expect(after).toMatchObject({ gallery_status: "visible", gallery_consent_text: petPhotos.form.consent, consent_text: OLD_CONSENT });
    expect(Date.now() - Date.parse(after.gallery_consented_at!)).toBeLessThan(60_000);
    expect(mocks.revalidateTag).toHaveBeenCalledWith("galerija", { expire: 0 });
    expect(await getGalleryPhoto(row.gallery_no)).toMatchObject({ petName: "Luna", species: "macka", comments: 0, reactions: { srce: 0, sapa: 0, zagrljaj: 0 } });

    // Drugi klik ne mijenja vrijeme objave i ne šalje ništa ponovno.
    const sent = mocks.sendEmail.mock.calls.length;
    await publishToGallery(row.withdraw_token);
    expect((await stored(row.id)).gallery_at).toBe(after.gallery_at);
    expect(mocks.sendEmail).toHaveBeenCalledTimes(sent);
  });

  it("stara rečenica ili ime s poveznicom, i skrivenom, i ranije odbijena fotografija prvo čekaju admina", async () => {
    const link = await oldPhoto({ sentence: "Pogledaj www.primjer.hr" });
    const hidden = await oldPhoto({ sentence: "Pogledaj prim\u200bjer.c\u200bom" });
    const reversed = await oldPhoto({ sentence: "Pogledaj \u202emoc.rejmirp" });
    const name = await oldPhoto({ pet_name: "kupi.com" });
    const rejected = await oldPhoto({ status: "rejected", decided_at: ago(1) });
    for (const row of [link, hidden, reversed, name, rejected]) {
      expect(await publishToGallery(row.withdraw_token)).toEqual({ no: row.gallery_no, status: "hidden" });
      expect(await getGalleryPhoto(row.gallery_no)).toBeNull();
      expect(mailTo(row.email!)[0].subject).toBe(petPhotos.email.received.subject);
    }
  });

  it("na društvene mreže ne može fotografija čiji vlasnik to nije dopustio", async () => {
    const row = await visiblePhoto({ social: false });
    const change = { status: "approved", decided_at: new Date().toISOString() };
    expect((await adminUser.client.from("pet_photos").update(change).eq("id", row.id)).error).not.toBeNull();
    expect((await adminUser.client.from("pet_photos").update({ social: true }).eq("id", row.id)).error).not.toBeNull();
  });
});

describe("dnevna granica", () => {
  it("preko granice je fotografija spremljena i čeka admina; prvi prikaz javlja vlasniku jednom", async () => {
    const waiting = async () => ((await adminUser.client.rpc("admin_attention")).data as { petPhotos: number }).petPhotos;
    const row = await oldPhoto({ gallery_consent_text: petPhotos.form.consent, gallery_consented_at: new Date().toISOString() });
    const before = await waiting();
    const { data } = await admin.rpc("publish_pet_photo", { p_token: row.withdraw_token, p_consent: "x", p_daily_max: 0 });
    expect(data).toEqual([{ id: row.id, gallery_no: row.gallery_no, gallery_status: "hidden" }]);
    expect(await stored(row.id)).toMatchObject({ gallery_at: null, gallery_consent_text: petPhotos.form.consent });
    expect(await waiting()).toBe(before + 1);
    expect(await notifyPublished(row.id)).toBe("skipped");

    expect((await show(adminUser.client, row.id)).data).toBe(true);
    expect(await waiting()).toBe(before);
    expect(await getGalleryPhoto(row.gallery_no)).not.toBeNull();
    expect([await notifyPublished(row.id), await notifyPublished(row.id)]).toEqual(["sent", "skipped"]);
  });

  it("poslužitelj šalje granicu od 100 fotografija dnevno", async () => {
    const row = await oldPhoto();
    const spy = vi.spyOn(globalThis, "fetch");
    try {
      await publishPhoto(row.withdraw_token);
      const call = spy.mock.calls.find(([input]) => String(input).endsWith("/rpc/publish_pet_photo"));
      expect(JSON.parse(String(call![1]!.body))).toMatchObject({ p_daily_max: 100 });
    } finally {
      spy.mockRestore();
    }
  });
});

describe("slika", () => {
  it("vidi se samo dok je fotografija vidljiva, i u predmemoriji ostaje najviše pet minuta", async () => {
    const email = `galerija-${run}-slika@test.tragsape.local`;
    const files = (["full", "medium", "thumb"] as const).map((variant) => ({ variant, data: Buffer.from(`slika ${variant}`) }));
    const { no } = await createPetPhoto({
      petName: "Đuro", species: "pas", living: true, sentence: "Krade čarape.", email, social: false, newsletter: false,
      ipHash: "sazetak", photo: { width: 4, height: 3, files },
    });
    const { data: row } = await admin.from("pet_photos").select("*").eq("email", email).single();
    created.push(row!.id);
    expect(no).toBe(row!.gallery_no);
    expect((await listGallery(null))[0]).toMatchObject({ no, petName: "Đuro" });

    for (const size of ["full", "medium", "thumb"]) {
      const response = await image(no!, size);
      expect([response.status, response.headers.get("content-type")]).toEqual([200, "image/webp"]);
      expect(await response.text()).toBe(`slika ${size}`);
      expect(Number(/max-age=(\d+)/.exec(response.headers.get("cache-control")!)![1])).toBeLessThanOrEqual(300);
    }
    const etag = (await image(no!)).headers.get("etag")!;
    expect((await image(no!, "thumb", { "if-none-match": etag })).status).toBe(304);
    for (const [wrongNo, size] of [[no!, "original"], [`0${no}`, "thumb"], ["abc", "thumb"], [999_999_999, "thumb"]] as const) {
      expect((await image(wrongNo, size)).status).toBe(404);
    }

    await show(adminUser.client, row!.id, "hidden");
    const hidden = await image(no!, "thumb", { "if-none-match": etag });
    expect([hidden.status, hidden.headers.get("cache-control")]).toEqual([404, "no-store"]);
    await show(adminUser.client, row!.id);
    expect((await image(no!)).status).toBe(200);
    await withdrawPetPhoto(row!.withdraw_token);
    expect((await image(no!, "thumb", { "if-none-match": etag })).status).toBe(404);
  });
});

describe("reakcije", () => {
  it("broji se jednom dnevno po vrsti, a isti posjetitelj je može maknuti", async () => {
    const { gallery_no: no, id } = await visiblePhoto();
    const ip = randomIp();
    expect((await react(no, "srce", true, ip)).body).toEqual({ reactions: { srce: 1, sapa: 0, zagrljaj: 0 } });
    expect(mocks.revalidateTag).toHaveBeenCalledWith("galerija", { expire: 0 });
    expect((await react(no, "srce", true, ip)).body.reactions.srce).toBe(1);
    expect((await react(no, "zagrljaj", true, ip)).body.reactions).toEqual({ srce: 1, sapa: 0, zagrljaj: 1 });
    expect((await react(no, "srce", true, ip, "Drugi")).body.reactions.srce).toBe(2);
    expect((await react(no, "srce", false, ip)).body.reactions.srce).toBe(1);
    // Sutra je isti posjetitelj drugi sažetak: jučerašnja reakcija ostaje, a nova se dodaje.
    await admin.from("pet_photo_reactions").update({ day: ago(1).slice(0, 10) }).eq("photo_id", id);
    expect((await react(no, "srce", true, ip)).body.reactions.srce).toBe(2);
    expect(await getGalleryPhoto(no)).toMatchObject({ reactions: { srce: 2, zagrljaj: 1 } });
  });

  it("neispravan zahtjev i previše zahtjeva ne upisuju ništa", async () => {
    const { gallery_no: no, id } = await visiblePhoto();
    for (const body of [{ no, kind: "palac", on: true }, { no: -1, kind: "srce", on: true }, { no, kind: "srce", on: "da" }, null, [], "nije json"]) {
      expect((await postReaction(jsonRequest(body))).status).toBe(400);
    }
    const ip = randomIp();
    await spendRateLimit(`galerija-reakcija:${dailyIpHash(jsonRequest({}, ip))}`, 120);
    expect(await react(no, "srce", true, ip)).toEqual({ status: 429, body: { error: "rate" } });
    expect(await rowsUnder(id)).toEqual([0, 0, 0]);
  });
});

describe("komentari", () => {
  it("vidi se odmah, a na info@ stiže najviše jedna dojava dnevno", async () => {
    const { gallery_no: no } = await visiblePhoto();
    const first = await comment(no, { author: " Ana ", text: " Prekrasna je. " });
    expect(first).toEqual({ status: 200, body: { comment: { id: expect.any(String), author: "Ana", text: "Prekrasna je.", createdAt: expect.any(String) } } });
    await comment(no, { text: "I meni." });
    expect((await listGalleryComments(no)).map((item) => item.text)).toEqual(["Prekrasna je.", "I meni."]);
    expect((await getGalleryPhoto(no))!.comments).toBe(2);
    expect(mocks.revalidateTag).toHaveBeenCalledTimes(2);
    expect(mailTo("info@tragsape.com").map((mail) => mail.subject)).toEqual([mails.ownerComments.subject]);
  });

  it("robot, prazan, predug i zabranjen tekst ne prolaze", async () => {
    const { gallery_no: no, id } = await visiblePhoto();
    const cases: Array<[Record<string, unknown>, string]> = [
      [{ website: "https://primjer.hr" }, "failed"],
      [{ elapsedMs: 200 }, "failed"],
      [{ elapsedMs: undefined }, "failed"],
      [{ no: "abc" }, "failed"],
      [{ author: "" }, "author"],
      [{ text: " \n " }, "empty"],
      [{ text: 7 }, "empty"],
      [{ text: "a".repeat(501) }, "long"],
      [{ text: "Kupi na www.primjer.hr" }, "blocked"],
      [{ text: "Javi se na ana@primjer.hr" }, "blocked"],
      [{ text: "Zovi +385 91 123 4567" }, "blocked"],
      [{ text: "prim\u200bjer.c\u200bom" }, "blocked"],
      [{ text: "\u200b\u200b" }, "empty"],
      [{ author: "KUPI.HR" }, "blocked"],
      [{ author: "\u3164" }, "author"],
    ];
    for (const [changes, error] of cases) {
      expect(await comment(no, changes), JSON.stringify(changes)).toEqual({ status: 400, body: { error } });
    }
    expect(await rowsUnder(id)).toEqual([0, 0, 0]);
    expect(mocks.sendEmail).not.toHaveBeenCalled();
  });

  it("s iste adrese prolazi deset komentara na sat, a neispravni se ne broje", async () => {
    const { gallery_no: no, id } = await visiblePhoto();
    const ip = randomIp();
    expect((await comment(no, { text: "" }, ip)).status).toBe(400);
    for (let sent = 0; sent < 10; sent += 1) {
      expect((await comment(no, {}, ip)).status).toBe(200);
    }
    expect(await comment(no, {}, ip)).toEqual({ status: 429, body: { error: "rate" } });
    expect(await rowsUnder(id)).toEqual([0, 10, 0]);
  });

  it("vlasnik fotografije sakrije samo komentar ispod svoje, a admin ga ne može vratiti", async () => {
    const [mine, other] = [await visiblePhoto(), await visiblePhoto()];
    const id = (await comment(mine.gallery_no)).body.comment.id;
    await report(mine.gallery_no, id);
    expect(await hideOwnComment(other.withdraw_token, id)).toBe(false);
    expect(await hideOwnComment("' or 1=1", id)).toBe(false);
    expect((await getOwnPhoto(mine.withdraw_token))!.comments).toHaveLength(1);
    expect(await hideOwnComment(mine.withdraw_token, id)).toBe(true);
    expect(await hideOwnComment(mine.withdraw_token, id)).toBe(false);
    expect(await listGalleryComments(mine.gallery_no)).toEqual([]);
    expect((await getOwnPhoto(mine.withdraw_token))!.comments).toEqual([]);
    expect((await admin.from("pet_photo_reports").select("closed_at").eq("comment_id", id).single()).data!.closed_at).not.toBeNull();
    expect((await adminUser.client.rpc("admin_set_pet_comment", { p_id: id, p_status: "visible" })).data).toBe(false);
  });
});

describe("prijave", () => {
  it("tri prijave istog posjetitelja ne sakriju fotografiju, a trojice različitih da; dojava ide za prvu", async () => {
    const { gallery_no: no, id } = await visiblePhoto();
    const ip = randomIp();
    for (const agent of ["A", "B", "C"]) {
      expect(await report(no, undefined, ip, agent)).toEqual(SENT);
    }
    expect((await stored(id)).gallery_status).toBe("visible");
    expect(await report(no)).toEqual(SENT);
    expect((await stored(id)).gallery_status).toBe("visible");
    expect(mocks.revalidateTag).not.toHaveBeenCalled();
    expect(await report(no)).toEqual(SENT);
    expect((await stored(id)).gallery_status).toBe("hidden");
    expect(mocks.revalidateTag).toHaveBeenCalledWith("galerija", { expire: 0 });
    expect(await getGalleryPhoto(no)).toBeNull();
    expect(await report(no)).toEqual({ status: 404, body: { error: "missing" } });
    const alerts = mailTo("info@tragsape.com");
    expect(alerts).toHaveLength(1);
    expect(alerts[0].subject).toContain("Luna");
    expect(alerts[0].text).toContain("/admin/fotografije?prikaz=waiting");
  });

  it("tri uređaja na istoj IPv6 mreži su jedan posjetitelj", async () => {
    const { gallery_no: no, id } = await visiblePhoto();
    const net = Array.from({ length: 2 }, () => Math.floor(Math.random() * 0xffff).toString(16)).join(":");
    for (const host of ["1", "2", "3"]) expect(await report(no, undefined, `2001:db8:${net}::${host}`)).toEqual(SENT);
    expect((await stored(id)).gallery_status).toBe("visible");
    expect(await rowsUnder(id)).toEqual([0, 0, 1]);
  });

  it("jedan čovjek kroz više dana ne sakrije ni fotografiju ni komentar: broje se samo prijave istog dana", async () => {
    const { gallery_no: no, id } = await visiblePhoto();
    const commentId = (await comment(no)).body.comment.id;
    const ip = randomIp();
    // Sažetak posjetitelja vrijedi jedan dan, pa isti čovjek sutra izgleda kao drugi.
    const midnight = async () => {
      const { data } = await admin.from("pet_photo_reports").select("id, created_at").eq("photo_id", id);
      for (const row of data!) {
        const created_at = new Date(Date.parse(row.created_at) - DAY).toISOString();
        await admin.from("pet_photo_reports").update({ created_at, visitor_hash: crypto.randomUUID() }).eq("id", row.id);
      }
    };
    for (let day = 1; day <= 4; day += 1) {
      expect(await report(no, undefined, ip)).toEqual(SENT);
      expect(await report(no, commentId, ip)).toEqual(SENT);
      expect((await stored(id)).gallery_status, `${day}. dan`).toBe("visible");
      expect(await listGalleryComments(no), `${day}. dan`).toHaveLength(1);
      await midnight();
    }
    expect(await rowsUnder(id)).toEqual([0, 1, 8]);
    // Prijave i dalje čekaju admina, a dojava je otišla samo za prvu prijavu fotografije i prvu prijavu komentara.
    expect(mailTo("info@tragsape.com").filter((mail) => mail.subject.includes("Luna"))).toHaveLength(2);
    for (let sent = 0; sent < 3; sent += 1) await report(no);
    expect((await stored(id)).gallery_status).toBe("hidden");
  });

  it("prijava, reakcija i komentar s tuđe stranice ne prolaze, jer nisu JSON", async () => {
    const { gallery_no: no, id } = await visiblePhoto();
    const foreign = (body: unknown) => {
      const headers = { "content-type": "text/plain", origin: "https://zlo.primjer", "sec-fetch-site": "cross-site", "x-forwarded-for": randomIp() };
      return new Request("http://localhost/api/pokazi-ljubimca", { method: "POST", headers, body: JSON.stringify(body) });
    };
    expect((await postReport(foreign({ no, reason: "drugo" }))).status).toBe(400);
    expect((await postReaction(foreign({ no, kind: "srce", on: true }))).status).toBe(400);
    expect((await postComment(foreign({ no, author: "Ana", text: "Lijep je.", website: "", elapsedMs: 9000 }))).status).toBe(400);
    expect(await rowsUnder(id)).toEqual([0, 0, 0]);
  });

  it("„u redu je” zatvara prijave; istog dana nove ne sakriju fotografiju, a idući dan opet da", async () => {
    const { gallery_no: no, id } = await visiblePhoto();
    for (let sent = 0; sent < 3; sent += 1) await report(no);
    expect((await show(adminUser.client, id)).data).toBe(true);
    const open = async () => (await admin.from("pet_photo_reports").select("id").eq("photo_id", id).is("closed_at", null)).data!.length;
    expect(await open()).toBe(0);
    for (let sent = 0; sent < 3; sent += 1) await report(no);
    expect([await open(), (await stored(id)).gallery_status]).toEqual([3, "visible"]);
    // Nova prijava nakon odluke opet javlja, jednom.
    expect(mailTo("info@tragsape.com")).toHaveLength(2);
    await admin.from("pet_photos").update({ gallery_reviewed_at: ago(1) }).eq("id", id);
    await report(no);
    expect((await stored(id)).gallery_status).toBe("hidden");
  });

  it("prijave komentara sakriju samo komentar, i on se broji među onim što čeka admina", async () => {
    const waiting = async () => ((await adminUser.client.rpc("admin_attention")).data as { petPhotos: number }).petPhotos;
    const { gallery_no: no, id } = await visiblePhoto();
    const other = await visiblePhoto();
    const commentId = (await comment(no)).body.comment.id;
    const before = await waiting();
    expect(await report(other.gallery_no, commentId)).toEqual({ status: 404, body: { error: "missing" } });
    for (let sent = 0; sent < 3; sent += 1) await report(no, commentId);
    expect(await listGalleryComments(no)).toEqual([]);
    expect((await stored(id)).gallery_status).toBe("visible");
    expect(await waiting()).toBe(before + 1);
    expect((await adminUser.client.rpc("admin_set_pet_comment", { p_id: commentId, p_status: "visible" })).data).toBe(true);
    expect(await listGalleryComments(no)).toHaveLength(1);
    expect(await waiting()).toBe(before);
  });

  it("neispravan razlog i oznaka komentara se odbijaju, a učestalost je ograničena", async () => {
    const { gallery_no: no, id } = await visiblePhoto();
    for (const body of [{ no, reason: "dosadno" }, { no, reason: "drugo", commentId: "1" }, { no, reason: "drugo", commentId: 1 }, { reason: "drugo" }]) {
      expect((await postReport(jsonRequest(body))).status).toBe(400);
    }
    const ip = randomIp();
    await spendRateLimit(`galerija-prijava:${dailyIpHash(jsonRequest({}, ip))}`, 10);
    expect(await report(no, undefined, ip)).toEqual({ status: 429, body: { error: "rate" } });
    expect(await rowsUnder(id)).toEqual([0, 0, 0]);
  });
});

describe("povlačenje", () => {
  it("odmah miče fotografiju, komentare, reakcije i prijave, i ne može se vratiti", async () => {
    const row = await visiblePhoto();
    const no = row.gallery_no;
    await comment(no);
    await react(no);
    await report(no);
    expect(await rowsUnder(row.id)).toEqual([1, 1, 1]);
    mocks.revalidateTag.mockClear();
    await withdrawPetPhoto(row.withdraw_token);
    expect(mocks.revalidateTag).toHaveBeenCalledWith("galerija", { expire: 0 });
    expect(await rowsUnder(row.id)).toEqual([0, 0, 0]);
    expect(await stored(row.id)).toMatchObject({ gallery_status: "none", email: null, sentence: null, ip_hash: null });
    expect(await getGalleryPhoto(no)).toBeNull();
    expect(await listGalleryComments(no)).toEqual([]);
    expect((await image(no)).status).toBe(404);
    expect((await comment(no)).status).toBe(404);
    expect(await publishToGallery(row.withdraw_token)).toBeNull();
    expect((await show(adminUser.client, row.id)).data).toBe(false);
    expect(await getOwnPhoto(row.withdraw_token)).toMatchObject({ withdrawn: true, status: "none", comments: [] });
  });
});

describe("poruke", () => {
  it("nakon objave vlasnik dobiva poveznicu na fotografiju i na svoju stranicu, a info@ dojavu za svaku", async () => {
    const rows = [await oldPhoto(), await oldPhoto()];
    for (const row of rows) await publishPhoto(row.withdraw_token);
    for (const row of rows) {
      const [mail, ...rest] = mailTo(row.email!);
      expect(rest).toEqual([]);
      expect(mail.subject).toBe("Luna je u našoj galeriji");
      expect(mail.html).toContain(`/pokazi-ljubimca/${row.gallery_no}"`);
      expect(mail.text).toContain(`/pokazi-ljubimca/moja?kljuc=${row.withdraw_token}`);
      expect(mail.text).not.toMatch(/\{(?:name|url)\}/);
    }
    const alerts = mailTo("info@tragsape.com");
    expect(alerts).toHaveLength(2);
    for (const row of rows) expect(JSON.stringify(alerts)).not.toContain(row.email);
  });

  it("poziv ide jednom, samo onima bez dopuštenja za stranicu; odbijenoj i povučenoj ne ide", async () => {
    const [old, rejected, withdrawn] = [await oldPhoto(), await oldPhoto({ status: "rejected", decided_at: ago(1) }), await oldPhoto()];
    const consented = await visiblePhoto();
    await withdrawPetPhoto(withdrawn.withdraw_token);
    await sendDuePetPhotoNotices();
    await sendDuePetPhotoNotices();
    expect(mailTo(old.email!)).toHaveLength(1);
    expect(mailTo(old.email!)[0].text).toContain(`/pokazi-ljubimca/moja?kljuc=${old.withdraw_token}`);
    expect((await stored(old.id)).gallery_invited_at).not.toBeNull();
    expect((await stored(old.id)).gallery_status).toBe("none");
    for (const row of [rejected, withdrawn, consented]) expect(mailTo(row.email!)).toEqual([]);
  });

  it("uz e-mail o objavi na mrežama poziv je dio istog e-maila, i drugi ne ide", async () => {
    const now = new Date().toISOString();
    const post = { status: "posted", decided_at: now, posted_at: now, post_url: "https://www.facebook.com/tragsape/posts/1" };
    const old = await oldPhoto(post);
    const consented = await visiblePhoto(post);
    expect([await notifyPosted(old.id), await notifyPosted(consented.id)]).toEqual(["sent", "sent"]);
    await sendDuePetPhotoNotices();
    expect(mailTo(old.email!)).toHaveLength(1);
    expect(mailTo(old.email!)[0].text).toContain(mails.inviteInPosted.body);
    expect(mailTo(old.email!)[0].text).toContain(`/pokazi-ljubimca/moja?kljuc=${old.withdraw_token}`);
    expect(mailTo(consented.email!)).toHaveLength(1);
    expect(mailTo(consented.email!)[0].text).not.toContain(mails.inviteInPosted.body);
  });

  it("poruke koje nisu otišle ponavlja dnevni posao", async () => {
    mocks.sendEmail.mockResolvedValue(false);
    const row = await oldPhoto();
    await publishPhoto(row.withdraw_token);
    await report(row.gallery_no);
    const { data } = await admin.from("pet_photo_reports").select("id").eq("photo_id", row.id).single();
    const keys = [`u-galeriji:${row.id}`, `nova-u-galeriji:${row.id}`, `prijava-galerije:${data!.id}`];
    const failed = await admin.from("service_notices").update({ failed_at: ago(1) }).in("key", keys).select("key");
    expect(failed.data).toHaveLength(3);
    mocks.sendEmail.mockReset().mockResolvedValue(true);
    await sendDuePetPhotoNotices();
    await sendDuePetPhotoNotices();
    expect(mailTo(row.email!)).toHaveLength(1);
    expect(mailTo("info@tragsape.com").filter((mail) => mail.subject.includes("Luna"))).toHaveLength(2);
  });
});

describe("brisanje po rokovima", () => {
  it("fotografija iz galerije ostaje, i sakrivena i odbijena za mreže; ona koja nikad nije prikazana nestaje", async () => {
    const old = { created_at: ago(400) };
    const kept = [await visiblePhoto(old), await visiblePhoto(old), await visiblePhoto(old)];
    await show(adminUser.client, kept[1].id, "hidden");
    await admin.from("pet_photos").update({ status: "rejected", decided_at: ago(60) }).eq("id", kept[2].id);
    const gone = [await oldPhoto(old), await oldPhoto(old), await visiblePhoto(old)];
    await publishPhoto(gone[1].withdraw_token, true);
    await withdrawPetPhoto(gone[2].withdraw_token);
    expect((await purgePetPhotos()).failed).toBe(0);
    const left = await admin.from("pet_photos").select("id").in("id", [...kept, ...gone].map((row) => row.id));
    expect(left.data!.map((row) => row.id).sort()).toEqual(kept.map((row) => row.id).sort());
  });
});
