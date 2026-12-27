import { checkFlowerName, hasBlockedWord, type MeadowSpecies } from "@/lib/meadow";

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
/** Toliko prijava različitih posjetitelja sakrije fotografiju ili komentar dok admin ne odluči. */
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
 * Tekst koji se javno vidi čim se pošalje (rečenica uz fotografiju, komentar): bez psovki, poveznica, e-mail adresa
 * i telefonskih brojeva, jer su kontakti u komentarima gotovo uvijek neželjena pošta.
 */
export function isBlockedText(text: string): boolean {
  return (
    hasBlockedWord(text) ||
    /https?:|www\.|\b[a-z0-9-]+\.(?:com|net|org|hr|info|io|ru|xyz|shop|site|online|link)\b|\S+@\S+\.\S+|(?:\+|\b00)\d[\d\s/-]{7,}/i.test(text)
  );
}

/** Zajednička provjera komentara: ime kao na Livadi (do 30 znakova), tekst do 500 znakova s najviše jednim praznim redom. */
export function checkGalleryComment(author: unknown, text: unknown): CommentCheck {
  const name = checkFlowerName(typeof author === "string" ? author : "");
  if (!name.ok) return { ok: false, reason: name.reason === "blocked" ? "blocked" : "author" };
  const body =
    typeof text === "string"
      ? text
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
