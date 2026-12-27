import { checkFlowerName, hasBlockedWord, type MeadowSpecies, type NameCheck } from "@/lib/meadow";

/**
 * Galerija ljubimaca na /pokazi-ljubimca (odluka vlasnika 27. 12. 2026.): što vidi svaki posjetitelj, reakcije i
 * pravila za komentar. Dijele je preglednik i poslužitelj. Čista logika, bez I/O.
 */

/** Reakcije redom kojim stoje ispod fotografije. */
export const GALLERY_REACTIONS = ["srce", "sapa", "zagrljaj"] as const;
export type GalleryReaction = (typeof GALLERY_REACTIONS)[number];
export type ReactionCounts = Record<GalleryReaction, number>;

/** Fotografija kakvu vidi javnost. E-mail, ključ i interna oznaka ovdje se nikad ne pojavljuju. */
export type GalleryPhoto = {
  /** Javni broj; ujedno adresa /pokazi-ljubimca/{no}. Imena u adresi nema. */
  no: number;
  petName: string;
  species: MeadowSpecies;
  living: boolean;
  sentence: string;
  width: number;
  height: number;
  /** Kad je objavljena na stranici (ISO). */
  publishedAt: string;
  reactions: ReactionCounts;
  comments: number;
};

export type GalleryComment = { id: string; author: string; text: string; createdAt: string };

export const GALLERY_PAGE_SIZE = 24;
export const MAX_COMMENT_LENGTH = 500;
export const MAX_COMMENT_AUTHOR_LENGTH = 30;
/** Komentar poslan brže od ovoga nakon otvaranja obrasca nije napisao čovjek. */
export const MIN_COMMENT_MS = 1500;
/** Toliko prijava različitih posjetitelja u istom danu sakrije fotografiju ili komentar dok admin ne odluči. */
export const REPORTS_TO_HIDE = 3;

export type GalleryImageSize = "full" | "medium" | "thumb";

export function galleryImageSrc(no: number, size: GalleryImageSize): string {
  return `/pokazi-ljubimca/slika/${no}/${size}`;
}

export function galleryPhotoPath(no: number): string {
  return `/pokazi-ljubimca/${no}`;
}

export function isGalleryReaction(value: unknown): value is GalleryReaction {
  return typeof value === "string" && (GALLERY_REACTIONS as readonly string[]).includes(value);
}

/** Javni broj iz adrese ili zahtjeva: pozitivan cijeli broj bez vodećih nula, inače null. */
export function parseGalleryNo(value: unknown): number | null {
  const text = typeof value === "number" ? String(value) : value;
  return typeof text === "string" && /^[1-9]\d{0,8}$/.test(text) ? Number(text) : null;
}

export type CommentProblem = "author" | "empty" | "long" | "blocked";
export type CommentCheck = { ok: true; author: string; text: string } | { ok: false; reason: CommentProblem };

/**
 * Znakovi koji se ne vide (nulti razmak, meka crtica, okretanje smjera, prazna slova) ne spremaju se: njima se poveznica
 * ili psovka sakrije od provjere, a čitatelj je i dalje vidi. Unutar emojija ostaju, jer ga ondje slažu.
 */
const EMOJI_OR_INVISIBLE =
  /(\p{Extended_Pictographic}(?:\uFE0F|\p{Emoji_Modifier})?(?:\u200D\p{Extended_Pictographic}(?:\uFE0F|\p{Emoji_Modifier})?)*)|[\p{Cf}\p{Default_Ignorable_Code_Point}\u2800]/gu;

export function stripInvisible(text: string): string {
  return text.replace(EMOJI_OR_INVISIBLE, (_, emoji?: string) => emoji ?? "");
}

/** Poveznica, i bez „https”; ispred kose crte vrijedi svaki nastavak („t.me/grupa”). „Rođen 5.mj/2015.” prolazi. */
const LINK =
  /https?:|www\.|\S@\S+\.\S|\p{L}[\p{N}-]*\.\p{L}{2,}\/\S|[\p{L}\p{N}-]\.(?:com|net|org|hr|eu|biz|info|io|ru|xyz|shop|site|online|link|app|club)(?![\p{L}\p{N}])/iu;
/** Nastavci koji su i naše riječi: „Dobar je.Si li tu?” je rečenica bez razmaka, a „primjer.si” i „PRIMJER.SI” poveznica. */
const WORDLIKE_LINK = /[\p{L}\p{N}-]\.(?:rs|ba|si|de|at|it|co|top|RS|BA|SI|DE|AT|IT|CO|TOP)(?![\p{L}\p{N}])/u;
/** Broj s pozivnim (+385, 00385) i domaći (091 234 5678, 01/2345-678, 091.234.56.78). Datumi poput 01.02.2015. i 05/2015 prolaze. */
const PHONE =
  /(?:\+|\b00)\d(?:[\s/().-]{0,3}\d){6,}|\b0\d{1,2}[\s/().-]{0,2}(?:\d{3}[\s/.-]?\d{3,4}|\d{4}[\s/.-]?\d{3}|\d{3}[\s/.-]?\d{2}[\s/.-]?\d{2})\b/;
/** Niz od barem tri odvojena slova: „k u r a c”, „k.u.r.a.c”. Bez „lookbehinda”, koji stariji iPhone ne čita. */
const SPELLED_OUT = /(^|[^\p{L}\p{N}])((?:\p{L}[^\p{L}\p{N}]+){2,}\p{L})(?![\p{L}\p{N}])/gu;

/**
 * Tekst koji se javno vidi čim se pošalje (rečenica uz fotografiju, komentar, ime): bez psovki, poveznica, e-mail
 * adresa i telefonskih brojeva, jer su kontakti u komentarima gotovo uvijek neželjena pošta. Gleda se onako kako ga
 * vidi čitatelj: bez nevidljivih znakova, sa slovima pune širine kao običnima i bez precrtavanja.
 */
export function isBlockedText(text: string): boolean {
  const seen = stripInvisible(text).normalize("NFKC").replace(/\p{M}/gu, "");
  const joined = seen.replace(SPELLED_OUT, (_, before: string, letters: string) => before + letters.replace(/\P{L}/gu, ""));
  return hasBlockedWord(seen) || hasBlockedWord(joined) || LINK.test(seen) || WORDLIKE_LINK.test(seen) || PHONE.test(seen);
}

/** Ime ljubimca i ime uz komentar: pravila kao za cvijet na Livadi, a uz to ne smije biti ni adresa stranice. */
export function checkPublicName(input: unknown): NameCheck {
  const name = checkFlowerName(stripInvisible(typeof input === "string" ? input : ""));
  return name.ok && isBlockedText(name.name) ? { ok: false, reason: "blocked" } : name;
}

/** Zajednička provjera komentara: ime kao na Livadi (do 30 znakova), tekst do 500 znakova s najviše jednim praznim redom. */
export function checkGalleryComment(author: unknown, text: unknown): CommentCheck {
  const name = checkPublicName(author);
  if (!name.ok) return { ok: false, reason: name.reason === "blocked" ? "blocked" : "author" };
  const body =
    typeof text === "string"
      ? stripInvisible(text)
          .normalize("NFC")
          .replace(/\r\n?/g, "\n")
          .replace(/[^\S\n]+/g, " ")
          .replace(/[^\P{Cc}\n]/gu, "")
          .replace(/ ?\n ?/g, "\n")
          .replace(/\n{3,}/g, "\n\n")
          .trim()
      : "";
  if (body === "") return { ok: false, reason: "empty" };
  if ([...body].length > MAX_COMMENT_LENGTH) return { ok: false, reason: "long" };
  return isBlockedText(body) ? { ok: false, reason: "blocked" } : { ok: true, author: name.name, text: body };
}
