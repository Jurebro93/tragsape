import "server-only";
import { cacheLife, cacheTag, revalidateTag } from "next/cache";
import type { MeadowSpecies } from "@/lib/meadow";
import {
  GALLERY_PAGE_SIZE,
  galleryPhotoPath,
  REPORTS_TO_HIDE,
  type GalleryComment,
  type GalleryPhoto,
  type GalleryReaction,
  type ReactionCounts,
} from "@/lib/pet-gallery";
import { checkPetName, checkSentence } from "@/lib/pet-photos";
import { fill } from "@/lib/text";
import { zagrebDay } from "@/lib/time";
import { petGalleryEmail as mails } from "@/messages/hr/pet-gallery-email";
import { petPhotos } from "@/messages/hr/pet-photos";
import { renderEmail } from "@/server/email/send";
import { alertOwner, sendOnce, type NoticeOutcome } from "@/server/email/service-notice";
import { env } from "@/server/env";
import { createAdminClient } from "@/server/supabase/admin";
import { createAnonClient } from "@/server/supabase/anon";
import type { Database } from "@/server/supabase/database.types";

/**
 * Galerija ljubimaca na /pokazi-ljubimca (odluka vlasnika 27. 12. 2026.; plan u `docs/plan/galerija-ljubimaca.md`).
 * Javno se čita anonimnim klijentom, kroz funkcije koje vraćaju samo javne stupce. Posjetitelj i vlasnik fotografije
 * nemaju račun, pa njihovi upisi idu servisnim ključem; o vidljivosti uvijek odlučuje baza.
 */

export const GALLERY_TAG = "galerija";
export const PET_PHOTO_BUCKET = "pet-photos";

/** Toliko novih fotografija dnevno vidi se odmah; ostale čekaju admina. */
const DAILY_VISIBLE = 100;
const NOTICE_LIMITS = { maxAttempts: 5, retryMinutes: 30 };
/** Koliko dana dnevni posao ponavlja poruku koja nije otišla. */
const RETRY_DAYS = 14;
const ADMIN_PATH = "/admin/fotografije";
/** Samo ono što čeka odluku admina: sakriveno i prijavljeno. */
const ADMIN_WAITING_PATH = "/admin/fotografije?prikaz=waiting";
const DAY_MS = 24 * 60 * 60 * 1000;
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

/** Zove se nakon svake promjene. Bez posluživanja stare inačice: povučena fotografija ne smije se pokazati ni jednom. */
export function galleryChanged(): void {
  revalidateTag(GALLERY_TAG, { expire: 0 });
}

// ---------------------------------------------------------------------------------------------
// Javno čitanje
// ---------------------------------------------------------------------------------------------

type GalleryRow = Database["public"]["Functions"]["pet_gallery"]["Returns"][number];

function toPhoto(row: GalleryRow): GalleryPhoto {
  return {
    no: row.gallery_no,
    petName: row.pet_name,
    species: row.species as MeadowSpecies,
    living: row.living,
    sentence: row.sentence,
    width: row.width,
    height: row.height,
    publishedAt: row.gallery_at,
    reactions: { srce: row.srce, sapa: row.sapa, zagrljaj: row.zagrljaj },
    comments: row.comments,
  };
}

/** Do `GALLERY_PAGE_SIZE` fotografija, najnovije prve; `before` je broj zadnje već prikazane. */
export async function listGallery(before: number | null): Promise<GalleryPhoto[]> {
  "use cache";
  cacheLife("minutes");
  cacheTag(GALLERY_TAG);
  const { data, error } = await createAnonClient().rpc("pet_gallery", { p_before: before ?? undefined, p_limit: GALLERY_PAGE_SIZE });
  if (error) {
    throw new Error(`Galerija: popis: ${error.message}`);
  }
  return data.map(toPhoto);
}

export async function getGalleryPhoto(no: number): Promise<GalleryPhoto | null> {
  "use cache";
  cacheLife("minutes");
  cacheTag(GALLERY_TAG);
  const { data, error } = await createAnonClient().rpc("pet_gallery_photo", { p_no: no });
  if (error) {
    throw new Error(`Galerija: fotografija: ${error.message}`);
  }
  return data[0] ? toPhoto(data[0]) : null;
}

/** Vidljivi komentari, najstariji prvi. */
export async function listGalleryComments(no: number): Promise<GalleryComment[]> {
  "use cache";
  cacheLife("minutes");
  cacheTag(GALLERY_TAG);
  const { data, error } = await createAnonClient().rpc("pet_gallery_comments", { p_no: no });
  if (error) {
    throw new Error(`Galerija: komentari: ${error.message}`);
  }
  return data.map((row) => ({ id: row.id, author: row.author, text: row.body, createdAt: row.created_at }));
}

/** Mapa datoteka fotografije dok je vidljiva, inače null. Bez predmemorije, da slika nestane kad i fotografija. */
export async function visiblePhotoFolder(no: number): Promise<string | null> {
  const { data, error } = await createAdminClient()
    .from("pet_photos")
    .select("storage_path")
    .eq("gallery_no", no)
    .eq("gallery_status", "visible")
    .maybeSingle();
  if (error) {
    throw new Error(`Galerija: slika: ${error.message}`);
  }
  return data?.storage_path ?? null;
}

// ---------------------------------------------------------------------------------------------
// Posjetitelji: reakcija, komentar, prijava. Null ili false: sadržaj više nije vidljiv.
// ---------------------------------------------------------------------------------------------

export async function setGalleryReaction(no: number, kind: GalleryReaction, visitorHash: string, on: boolean): Promise<ReactionCounts | null> {
  const { data, error } = await createAdminClient().rpc("set_pet_photo_reaction", { p_no: no, p_kind: kind, p_visitor: visitorHash, p_on: on });
  if (error) {
    throw new Error(`Galerija: reakcija: ${error.message}`);
  }
  if (!data[0]) {
    return null;
  }
  galleryChanged();
  return { srce: data[0].srce, sapa: data[0].sapa, zagrljaj: data[0].zagrljaj };
}

/** Komentar već provjeren kroz `checkGalleryComment`. */
export async function addGalleryComment(no: number, author: string, text: string): Promise<GalleryComment | null> {
  const { data, error } = await createAdminClient().rpc("add_pet_photo_comment", { p_no: no, p_author: author, p_body: text });
  if (error) {
    throw new Error(`Galerija: komentar: ${error.message}`);
  }
  if (!data[0]) {
    return null;
  }
  galleryChanged();
  const { subject, heading, body, button, footnote } = mails.ownerComments;
  await alertOwner(
    `komentari-galerije:${zagrebDay()}`,
    { subject, heading, paragraphs: [body], button: { label: button, path: ADMIN_PATH }, footnote },
    NOTICE_LIMITS,
  );
  return { id: data[0].id, author, text, createdAt: data[0].created_at };
}

export const REPORT_REASONS = ["neprimjereno", "tudja", "dijete", "drugo"] as const;
export type ReportReason = (typeof REPORT_REASONS)[number];

/** Prijava fotografije, ili komentara uz nju; treća u istom danu, od različitih posjetitelja, sadržaj sakrije. */
export async function reportGalleryContent(no: number, commentId: string | null, reason: ReportReason, visitorHash: string): Promise<boolean> {
  const { data, error } = await createAdminClient().rpc("report_pet_photo", {
    p_no: no,
    p_comment: commentId ?? undefined,
    p_reason: reason,
    p_visitor: visitorHash,
    p_hide_at: REPORTS_TO_HIDE,
  });
  if (error) {
    throw new Error(`Galerija: prijava: ${error.message}`);
  }
  if (!data[0]) {
    return false;
  }
  if (data[0].hidden) {
    galleryChanged();
  }
  if (data[0].first_report) {
    await alertReport(data[0].first_report);
  }
  return true;
}

// ---------------------------------------------------------------------------------------------
// Vlasnik fotografije, s ključem iz e-maila
// ---------------------------------------------------------------------------------------------

export type OwnPhoto = {
  no: number;
  petName: string;
  living: boolean;
  status: "none" | "visible" | "hidden";
  withdrawn: boolean;
  comments: GalleryComment[];
};

function ownPhotoUrl(token: string): string {
  return `${env.siteUrl}/pokazi-ljubimca/moja?kljuc=${token}`;
}

/** Null za nepoznat ili neispravan ključ. */
export async function getOwnPhoto(token: string): Promise<OwnPhoto | null> {
  if (!UUID.test(token)) {
    return null;
  }
  const admin = createAdminClient();
  const { data: photo, error } = await admin
    .from("pet_photos")
    .select("id, gallery_no, pet_name, living, status, gallery_status")
    .eq("withdraw_token", token)
    .maybeSingle();
  if (error) {
    throw new Error(`Galerija: vlastita fotografija: ${error.message}`);
  }
  if (!photo) {
    return null;
  }
  const comments = await admin
    .from("pet_photo_comments")
    .select("id, author, body, created_at")
    .eq("photo_id", photo.id)
    .eq("status", "visible")
    .order("created_at");
  if (comments.error) {
    throw new Error(`Galerija: komentari uz vlastitu fotografiju: ${comments.error.message}`);
  }
  return {
    no: photo.gallery_no,
    petName: photo.pet_name,
    living: photo.living,
    status: photo.gallery_status as OwnPhoto["status"],
    withdrawn: photo.status === "withdrawn",
    comments: comments.data.map((row) => ({ id: row.id, author: row.author, text: row.body, createdAt: row.created_at })),
  };
}

export type PublishResult = { no: number; status: "visible" | "hidden" };

/**
 * Prikazuje fotografiju u galeriji i šalje obavijesti; `hidden` znači da čeka admina. Uz fotografiju bez dopuštenja za
 * stranicu sprema se tekst koji je njezin vlasnik upravo vidio (`petPhotos.form.consent`). Null za nepoznat ključ i
 * povučenu fotografiju. Ponovljeni poziv ništa ne mijenja i ne šalje.
 */
export async function publishPhoto(token: string, hold = false): Promise<PublishResult | null> {
  const { data, error } = await createAdminClient().rpc("publish_pet_photo", {
    p_token: token,
    p_consent: petPhotos.form.consent,
    p_daily_max: DAILY_VISIBLE,
    p_hold: hold,
  });
  if (error) {
    throw new Error(`Galerija: objava: ${error.message}`);
  }
  const photo = data[0];
  if (!photo) {
    return null;
  }
  galleryChanged();
  await (photo.gallery_status === "visible" ? notifyPublished(photo.id) : notifyWaiting(photo.id));
  await alertNewPhoto(photo.id);
  return { no: photo.gallery_no, status: photo.gallery_status as PublishResult["status"] };
}

/**
 * „Objavi u galeriji” uz fotografiju poslanu prije galerije. Njezino ime i rečenica spremljeni su prije pravila za javni
 * tekst; što bi se danas odbilo ili spremilo drukčije (nevidljivi znakovi) prvo pogleda admin.
 */
export async function publishToGallery(token: string): Promise<PublishResult | null> {
  if (!UUID.test(token)) {
    return null;
  }
  const { data, error } = await createAdminClient().from("pet_photos").select("pet_name, sentence").eq("withdraw_token", token).maybeSingle();
  if (error) {
    throw new Error(`Galerija: objava starije fotografije: ${error.message}`);
  }
  if (!data) {
    return null;
  }
  const name = checkPetName(data.pet_name);
  const sentence = checkSentence(data.sentence);
  return publishPhoto(token, !(name.ok && name.name === data.pet_name && sentence.ok && sentence.sentence === data.sentence));
}

/** Vraća je li komentar sada sakriven; false i kad ključ nije od fotografije ispod koje komentar stoji. */
export async function hideOwnComment(token: string, commentId: string): Promise<boolean> {
  if (!UUID.test(token) || !UUID.test(commentId)) {
    return false;
  }
  const { data, error } = await createAdminClient().rpc("hide_own_pet_comment", { p_token: token, p_comment: commentId });
  if (error) {
    throw new Error(`Galerija: skrivanje komentara: ${error.message}`);
  }
  if (data) {
    galleryChanged();
  }
  return data;
}

// ---------------------------------------------------------------------------------------------
// Poruke: svaka jednom po ključu, a neuspjelu ponavlja dnevni posao. Nijedna ne baca grešku.
// ---------------------------------------------------------------------------------------------

async function noticePhoto(id: string) {
  const { data, error } = await createAdminClient()
    .from("pet_photos")
    .select("pet_name, living, email, gallery_no, gallery_status, gallery_consent_text, gallery_invited_at, withdraw_token")
    .eq("id", id)
    .maybeSingle();
  if (error) {
    console.error(`[galerija] poruka nije poslana (${id})`, error.message);
  }
  return data;
}

type GalleryMail = { subject: string; heading: string; body: string; button: string; footnote: string };

/** Tekst poruke s imenom i poveznicom na `/moja`; gumb vodi na `buttonUrl`. */
function photoEmail(
  mail: GalleryMail,
  photo: { pet_name: string; withdraw_token: string },
  buttonUrl: string,
) {
  const vars = { name: photo.pet_name, url: ownPhotoUrl(photo.withdraw_token) };
  return {
    subject: fill(mail.subject, vars),
    ...renderEmail({
      heading: fill(mail.heading, vars),
      paragraphs: [fill(mail.body, vars)],
      button: { label: mail.button, url: buttonUrl },
      footnote: fill(mail.footnote, vars),
    }),
  };
}

/** Vlasniku fotografije, prvi put kad je vidljiva: odmah nakon slanja, ili kad admin prikaže onu koja je čekala. */
export async function notifyPublished(id: string): Promise<NoticeOutcome> {
  const photo = await noticePhoto(id);
  if (!photo?.email || photo.gallery_status !== "visible") {
    return "skipped";
  }
  const mail = photoEmail(mails.published, photo, `${env.siteUrl}${galleryPhotoPath(photo.gallery_no)}`);
  return sendOnce(`u-galeriji:${id}`, { to: photo.email, ...mail }, NOTICE_LIMITS);
}

/** Vlasniku fotografije koja čeka admina: potvrda i poveznica kojom je može povući. */
async function notifyWaiting(id: string): Promise<NoticeOutcome> {
  const photo = await noticePhoto(id);
  if (!photo?.email || photo.gallery_status !== "hidden") {
    return "skipped";
  }
  const mail = petPhotos.email.received;
  const { html, text } = renderEmail({
    heading: mail.heading,
    paragraphs: [fill(photo.living ? mail.living : mail.gone, { name: photo.pet_name }), mail.next, mail.private],
    footnote: fill(petPhotos.email.withdraw, { url: ownPhotoUrl(photo.withdraw_token) }),
  });
  return sendOnce(`ceka-galeriju:${id}`, { to: photo.email, subject: mail.subject, html, text }, NOTICE_LIMITS);
}

/** Poziv vlasniku fotografije poslane prije galerije, dok je nije sam objavio. */
async function sendInvite(id: string): Promise<NoticeOutcome> {
  const photo = await noticePhoto(id);
  if (!photo?.email || photo.gallery_consent_text || photo.gallery_invited_at) {
    return "skipped";
  }
  const mail = photoEmail(mails.invite, photo, ownPhotoUrl(photo.withdraw_token));
  const outcome = await sendOnce(`poziv-u-galeriju:${id}`, { to: photo.email, ...mail }, NOTICE_LIMITS);
  if (outcome === "sent") {
    await createAdminClient().from("pet_photos").update({ gallery_invited_at: new Date().toISOString() }).eq("id", id);
  }
  return outcome;
}

/** Isti poziv kao dio e-maila o objavi na društvenoj mreži; prazno kad ga ne treba. */
export function inviteParagraphs(photo: { gallery_consent_text: string | null; gallery_invited_at: string | null; withdraw_token: string }): string[] {
  return photo.gallery_consent_text || photo.gallery_invited_at
    ? []
    : [mails.inviteInPosted.body, fill(mails.inviteInPosted.link, { url: ownPhotoUrl(photo.withdraw_token) })];
}

function alertAbout(key: string, mail: GalleryMail, petName: string, path: string): Promise<NoticeOutcome> {
  const vars = { name: petName };
  return alertOwner(
    key,
    {
      subject: fill(mail.subject, vars),
      heading: fill(mail.heading, vars),
      paragraphs: [mail.body],
      button: { label: mail.button, path },
      footnote: mail.footnote,
    },
    NOTICE_LIMITS,
  );
}

/** Dojava na info@ za svaku novu fotografiju, jer se vidi odmah; za onu koja čeka tekst je drukčiji. */
async function alertNewPhoto(id: string): Promise<NoticeOutcome> {
  const photo = await noticePhoto(id);
  if (!photo || photo.gallery_status === "none") {
    return "skipped";
  }
  return photo.gallery_status === "visible"
    ? alertAbout(`nova-u-galeriji:${id}`, mails.ownerNew, photo.pet_name, ADMIN_PATH)
    : alertAbout(`nova-u-galeriji:${id}`, mails.ownerWaiting, photo.pet_name, ADMIN_WAITING_PATH);
}

/** Dojava na info@ za prvu otvorenu prijavu sadržaja. */
async function alertReport(reportId: string): Promise<NoticeOutcome> {
  const { data, error } = await createAdminClient()
    .from("pet_photo_reports")
    .select("closed_at, pet_photos(pet_name)")
    .eq("id", reportId)
    .maybeSingle();
  if (error) {
    console.error(`[galerija] dojava o prijavi nije poslana (${reportId})`, error.message);
    return "failed";
  }
  if (!data || data.closed_at) {
    return "skipped";
  }
  return alertAbout(`prijava-galerije:${reportId}`, mails.ownerReport, data.pet_photos.pet_name, ADMIN_WAITING_PATH);
}

/** Dnevni posao: pozivi starijim fotografijama i poruke koje nisu otišle odmah. */
export async function sendDueGalleryNotices(now: Date = new Date()): Promise<{ sent: number; failed: number }> {
  const admin = createAdminClient();
  const summary = { sent: 0, failed: 0 };
  const add = (outcome: NoticeOutcome) => {
    if (outcome !== "skipped") summary[outcome] += 1;
  };
  const retries = [
    ["u-galeriji:", notifyPublished],
    ["ceka-galeriju:", notifyWaiting],
    ["nova-u-galeriji:", alertNewPhoto],
    ["prijava-galerije:", alertReport],
  ] as const;
  for (const [prefix, send] of retries) {
    const { data, error } = await admin
      .from("service_notices")
      .select("key")
      .like("key", `${prefix}%`)
      .is("sent_at", null)
      .not("failed_at", "is", null)
      .gte("claimed_at", new Date(now.getTime() - RETRY_DAYS * DAY_MS).toISOString());
    if (error) {
      throw new Error(`Galerija: neposlane poruke: ${error.message}`);
    }
    for (const { key } of data) {
      add(await send(key.slice(prefix.length)));
    }
  }
  const { data: uninvited, error } = await admin
    .from("pet_photos")
    .select("id")
    .in("status", ["new", "approved", "posted"])
    .is("gallery_consent_text", null)
    .is("gallery_invited_at", null)
    .order("created_at");
  if (error) {
    throw new Error(`Galerija: pozivi: ${error.message}`);
  }
  for (const { id } of uninvited) {
    add(await sendInvite(id));
  }
  return summary;
}
