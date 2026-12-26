import "server-only";
import type { MeadowSpecies } from "@/lib/meadow";
import { fill } from "@/lib/text";
import { zagrebDay } from "@/lib/time";
import { petPhotos as t } from "@/messages/hr/pet-photos";
import { renderEmail, sendEmail } from "@/server/email/send";
import { alertOwner, sendOnce, type NoticeOutcome } from "@/server/email/service-notice";
import { env } from "@/server/env";
import { removePhotoFiles, variantPath, type ProcessedPhoto } from "@/server/memorials/photos";
import { subscribe } from "@/server/newsletter";
import { createAdminClient } from "@/server/supabase/admin";

/**
 * Fotografije sa stranice „Pokaži nam svog ljubimca” (odluka vlasnika 26. 12. 2026.): prijem, povlačenje,
 * obavijesti i brisanje po rokovima. Pošiljatelj nema račun, pa sve ide servisnim ključem; javne uloge
 * nemaju pravo ni na tablicu ni na spremnik. Admin odlučuje kroz RLS (`src/server/admin/pet-photos.ts`).
 */

export const PET_PHOTO_BUCKET = "pet-photos";

const DAY_MS = 24 * 60 * 60 * 1000;
/** Odbijena fotografija briše se ovoliko dana nakon odluke. */
const REJECTED_DAYS = 30;
/** Fotografija koja nije objavljena briše se ovoliko mjeseci nakon slanja, i kad je odobrena; povučenoj tada nestaje redak. */
const UNPOSTED_MONTHS = 6;
/** Koliko dana dnevni posao ponavlja obavijest koja nije otišla. */
const RETRY_DAYS = 14;
const NOTICE_LIMITS = { maxAttempts: 5, retryMinutes: 30 };

function withdrawFootnote(token: string): string {
  return fill(t.email.withdraw, { url: `${env.siteUrl}/pokazi-ljubimca/povuci?kljuc=${token}` });
}

/**
 * Sprema fotografiju i dopuštenje, pa šalje potvrdu pošiljatelju i dojavu vlasniku stranice. Redak ide prvi, da
 * u spremniku nikad ne ostane datoteka za koju se ne zna. Baca grešku ako fotografija nije spremljena.
 */
export async function createPetPhoto(input: {
  petName: string;
  species: MeadowSpecies;
  living: boolean;
  sentence: string;
  email: string;
  newsletter: boolean;
  ipHash: string;
  photo: ProcessedPhoto;
}): Promise<void> {
  const admin = createAdminClient();
  const id = crypto.randomUUID();
  const { data, error } = await admin
    .from("pet_photos")
    .insert({
      id,
      pet_name: input.petName,
      species: input.species,
      living: input.living,
      sentence: input.sentence,
      email: input.email,
      consent_text: t.form.consent,
      storage_path: id,
      width: input.photo.width,
      height: input.photo.height,
      ip_hash: input.ipHash,
    })
    .select("withdraw_token")
    .single();
  if (error) {
    throw new Error(`Fotografija ljubimca nije upisana: ${error.message}`);
  }
  for (const file of input.photo.files) {
    const { error: uploadError } = await admin.storage
      .from(PET_PHOTO_BUCKET)
      .upload(variantPath(id, file.variant), file.data, { contentType: "image/webp" });
    if (!uploadError) continue;
    if (await removePhotoFiles(admin, id, PET_PHOTO_BUCKET)) {
      await admin.from("pet_photos").delete().eq("id", id);
    } else {
      // Spremnik ne odgovara ni za brisanje: redak bez osobnih podataka ostaje da datoteke obriše dnevni posao.
      await admin.rpc("withdraw_pet_photo", { p_token: data.withdraw_token });
    }
    throw new Error(`Fotografija ljubimca nije spremljena: ${uploadError.message}`);
  }

  const mail = t.email.received;
  const { html, text } = renderEmail({
    heading: mail.heading,
    paragraphs: [fill(input.living ? mail.living : mail.gone, { name: input.petName }), mail.next, mail.private],
    footnote: withdrawFootnote(data.withdraw_token),
  });
  await sendEmail({ to: input.email, subject: mail.subject, html, text });
  if (input.newsletter) {
    // Newsletter ima vlastitu potvrdu e-mailom; fotografija je primljena i ako prijava na njega ne uspije.
    await subscribe(input.email, "pokazi-ljubimca", t.form.newsletter).catch((failure) => {
      console.error("[fotografije] prijava na newsletter nije uspjela", failure);
    });
  }
  const { subject, heading, body, button, footnote } = t.email.ownerNew;
  await alertOwner(
    `nova-fotografija:${zagrebDay()}`,
    { subject, heading, paragraphs: [body], button: { label: button, path: "/admin/fotografije" }, footnote },
    NOTICE_LIMITS,
  );
}

const TOKEN = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

async function deleteWithdrawnFiles(photo: { id: string; storage_path: string }): Promise<boolean> {
  const admin = createAdminClient();
  if (!(await removePhotoFiles(admin, photo.storage_path, PET_PHOTO_BUCKET))) {
    return false;
  }
  const { error } = await admin.from("pet_photos").update({ deleted_files_at: new Date().toISOString() }).eq("id", photo.id);
  return !error;
}

/**
 * Objavu na Facebooku ili Instagramu ne možemo obrisati sami, pa vlasnik stranice dobiva njezinu adresu. Odobrena
 * fotografija možda je već u planu objava ili objavljena, a adresa još nije upisana, pa dojava ide i za nju.
 */
function alertWithdrawn(photo: { id: string; pet_name: string; post_url: string | null }): Promise<NoticeOutcome> {
  const { subject, heading, body, link, ads, footnote } = t.email.ownerWithdrawn;
  return alertOwner(
    `povucena-fotografija:${photo.id}`,
    photo.post_url
      ? { subject, heading, paragraphs: [fill(body, { name: photo.pet_name }), fill(link, { url: photo.post_url }), ads], footnote }
      : {
          subject: t.email.ownerWithdrawnApproved.subject,
          heading: t.email.ownerWithdrawnApproved.heading,
          paragraphs: [fill(t.email.ownerWithdrawnApproved.body, { name: photo.pet_name })],
          button: { label: t.email.ownerNew.button, path: "/admin/fotografije?stanje=withdrawn" },
          footnote,
        },
    NOTICE_LIMITS,
  );
}

/**
 * Povlačenje gumbom s poveznice iz e-maila. Vraća je li fotografija već bila objavljena, ili null za nepoznat
 * ključ. Ponovljeno povlačenje je bez greške. Datoteke koje se ne uspiju obrisati odmah briše dnevni posao.
 */
export async function withdrawPetPhoto(token: string): Promise<{ posted: boolean } | null> {
  if (!TOKEN.test(token)) {
    return null;
  }
  const { data, error } = await createAdminClient().rpc("withdraw_pet_photo", { p_token: token });
  if (error) {
    throw new Error(`Fotografija ljubimca nije povučena: ${error.message}`);
  }
  const photo = data?.[0];
  if (!photo) {
    return null;
  }
  if (!photo.deleted_files_at && !(await deleteWithdrawnFiles(photo))) {
    console.error(`[fotografije] datoteke povučene fotografije još nisu obrisane (${photo.id})`);
  }
  if (photo.decided_at) {
    await alertWithdrawn(photo);
  }
  return { posted: Boolean(photo.post_url) };
}

/**
 * Javlja vlasniku fotografije da je objavljena, s adresom objave. Šalje se jednom po fotografiji, i kad je
 * pozovu admin i dnevni posao istodobno. Radi samo s već objavljenom fotografijom.
 */
export async function notifyPosted(id: string): Promise<NoticeOutcome> {
  const admin = createAdminClient();
  const { data: photo, error } = await admin
    .from("pet_photos")
    .select("pet_name, living, email, post_url, withdraw_token")
    .eq("id", id)
    .eq("status", "posted")
    .is("notified_at", null)
    .maybeSingle();
  if (error) {
    console.error(`[fotografije] obavijest o objavi nije poslana (${id})`, error.message);
    return "failed";
  }
  if (!photo?.email || !photo.post_url) {
    return "skipped";
  }
  const mail = t.email.posted;
  const vars = { name: photo.pet_name };
  const { html, text } = renderEmail({
    heading: fill(mail.heading, vars),
    paragraphs: photo.living ? [mail.living, mail.shareLiving] : [mail.gone, mail.shareGone],
    button: { label: mail.button, url: photo.post_url },
    footnote: withdrawFootnote(photo.withdraw_token),
  });
  const outcome = await sendOnce(
    `objavljena-fotografija:${id}`,
    { to: photo.email, subject: fill(mail.subject, vars), html, text },
    NOTICE_LIMITS,
  );
  if (outcome === "sent") {
    await admin.from("pet_photos").update({ notified_at: new Date().toISOString() }).eq("id", id);
  }
  return outcome;
}

/** Dnevni posao: obavijesti o objavi i dojave o povučenim fotografijama koje nisu otišle odmah. */
export async function sendDuePetPhotoNotices(now: Date = new Date()): Promise<{ sent: number; failed: number }> {
  const admin = createAdminClient();
  const since = new Date(now.getTime() - RETRY_DAYS * DAY_MS).toISOString();
  const [posted, withdrawn] = await Promise.all([
    admin.from("pet_photos").select("id").eq("status", "posted").is("notified_at", null).gte("posted_at", since),
    admin
      .from("pet_photos")
      .select("id, pet_name, post_url")
      .eq("status", "withdrawn")
      .not("decided_at", "is", null)
      .gte("deleted_files_at", since),
  ]);
  if (posted.error || withdrawn.error) {
    throw new Error(`Obavijesti o fotografijama: ${(posted.error ?? withdrawn.error)?.message}`);
  }
  const summary = { sent: 0, failed: 0 };
  const add = (outcome: NoticeOutcome) => {
    if (outcome !== "skipped") summary[outcome] += 1;
  };
  for (const photo of posted.data) {
    add(await notifyPosted(photo.id));
  }
  for (const photo of withdrawn.data) {
    add(await alertWithdrawn(photo));
  }
  return summary;
}

/**
 * Brisanje po rokovima: odbijene, neobjavljene i datoteke povučenih koje se nisu dale obrisati odmah. Prvo
 * datoteke, pa redak: dok datoteke postoje, zna se čije su i brisanje se sutra ponavlja. Redak ostaje samo uz
 * objavljenu fotografiju, i kad je povučena, kao zapis o dopuštenju.
 */
export async function purgePetPhotos(now: Date = new Date()): Promise<{ deleted: number; failed: number }> {
  const admin = createAdminClient();
  const rejectedBefore = new Date(now.getTime() - REJECTED_DAYS * DAY_MS).toISOString();
  const unposted = new Date(now);
  unposted.setUTCMonth(unposted.getUTCMonth() - UNPOSTED_MONTHS);
  const { data, error } = await admin
    .from("pet_photos")
    .select("id, status, storage_path, deleted_files_at")
    .or(
      [
        `and(status.eq.rejected,decided_at.lt.${rejectedBefore})`,
        `and(post_url.is.null,created_at.lt.${unposted.toISOString()})`,
        "and(status.eq.withdrawn,deleted_files_at.is.null)",
      ].join(","),
    )
    .order("created_at");
  if (error) {
    throw new Error(`Brisanje fotografija: ${error.message}`);
  }
  const summary = { deleted: 0, failed: 0 };
  for (const photo of data) {
    let done: boolean;
    if (photo.status === "withdrawn" && !photo.deleted_files_at) {
      done = await deleteWithdrawnFiles(photo);
    } else {
      done =
        (await removePhotoFiles(admin, photo.storage_path, PET_PHOTO_BUCKET)) &&
        !(await admin.from("pet_photos").delete().eq("id", photo.id).eq("status", photo.status)).error;
    }
    summary[done ? "deleted" : "failed"] += 1;
  }
  return summary;
}
