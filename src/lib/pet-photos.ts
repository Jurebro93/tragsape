import { isCorrectionEmail } from "@/lib/corrections";
import type { NameCheck } from "@/lib/meadow";
import { checkPublicName, isBlockedText, stripInvisible } from "@/lib/pet-gallery";

/**
 * Stranica „Pokaži nam svog ljubimca”: provjere polja koje dijele obrazac i poslužitelj, stanja
 * fotografije i oblik odgovora rute `/api/pokazi-ljubimca`. Čista logika, bez I/O.
 */

/**
 * Put do društvenih mreža: nova → odobrena → objavljena, ili odbijena; povučena je kad je vlasnik povuče. Vidi li se
 * fotografija u galeriji, odvojeno je stanje (`gallery_status`).
 */
export const PET_PHOTO_STATUSES = ["new", "approved", "rejected", "posted", "withdrawn"] as const;
export type PetPhotoStatus = (typeof PET_PHOTO_STATUSES)[number];

/** Obrazac poslan brže od ovoga nije ispunio čovjek. */
export const MIN_FILL_MS = 2500;
export const MAX_SENTENCE_LENGTH = 200;

/** Greška uz polje (`photo`, `size` i `type` su sve uz fotografiju) ili uz cijeli obrazac (`rate`, `failed`). */
export const PET_PHOTO_ERRORS = [
  "photo",
  "size",
  "type",
  "name",
  "species",
  "living",
  "sentence",
  "email",
  "consent",
  "rate",
  "failed",
] as const;
export type PetPhotoError = (typeof PET_PHOTO_ERRORS)[number];
/** `no` je javni broj fotografije; null kad se još ne vidi jer čeka admina. */
export type PetPhotoResponse = { status: "sent"; no: number | null } | { error: PetPhotoError };

/** Ime ljubimca: 1–30 znakova, bez psovki i poveznica. Ista pravila vrijede za ime uz komentar. */
export function checkPetName(input: unknown): NameCheck {
  return checkPublicName(input);
}

export type SentenceCheck = { ok: true; sentence: string } | { ok: false; reason: "empty" | "long" | "blocked" };

/**
 * Jedna rečenica o ljubimcu. Vidi se čim se pošalje, pa uz duljinu vrijede i pravila za javni tekst (`isBlockedText`).
 * Kontrolni znakovi postaju razmak: nulti znak baza ne prima.
 */
export function checkSentence(input: unknown): SentenceCheck {
  const sentence = typeof input === "string" ? stripInvisible(input).normalize("NFC").replace(/[\s\p{Cc}]+/gu, " ").trim() : "";
  if (sentence === "") {
    return { ok: false, reason: "empty" };
  }
  if ([...sentence].length > MAX_SENTENCE_LENGTH) {
    return { ok: false, reason: "long" };
  }
  return isBlockedText(sentence) ? { ok: false, reason: "blocked" } : { ok: true, sentence };
}

export type EmailCheck = { ok: true; email: string } | { ok: false };

/**
 * Adresa malim slovima, da ista adresa uvijek bude isti zapis i isto ograničenje. Znakovi kojima se u e-mailu piše
 * ime uz adresu ili popis adresa ne prolaze: „a<ana@primjer.hr>” stiže na ana@primjer.hr, a brojao bi se zasebno.
 */
export function checkEmail(input: unknown): EmailCheck {
  const email = typeof input === "string" ? input.trim().toLowerCase() : "";
  return isCorrectionEmail(email) && !/[<>()[\]\\,;:"\p{C}]/u.test(email) ? { ok: true, email } : { ok: false };
}

const POST_HOSTS = ["www.facebook.com", "facebook.com", "www.instagram.com"];

export type PostUrlCheck = { ok: true; url: string } | { ok: false };

/**
 * Adresa objave koju upisuje admin; ide u gumb e-maila vlasniku fotografije, pa smije voditi samo na
 * Facebook ili Instagram. Isto pravilo čuva i baza (`pet_photos.post_url`).
 */
export function checkPostUrl(input: unknown): PostUrlCheck {
  let url: URL;
  try {
    url = new URL(typeof input === "string" ? input.trim() : "");
  } catch {
    return { ok: false };
  }
  const allowed =
    url.protocol === "https:" &&
    POST_HOSTS.includes(url.hostname) &&
    url.port === "" &&
    url.username === "" &&
    url.password === "" &&
    url.pathname !== "/" &&
    url.href.length <= 500;
  return allowed ? { ok: true, url: url.href } : { ok: false };
}
