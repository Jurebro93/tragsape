import {
  checkGalleryComment,
  checkPublicName,
  GALLERY_REACTIONS,
  galleryImageSrc,
  galleryPhotoPath,
  isGalleryReaction,
  type CommentProblem,
  type GalleryComment,
  type GalleryPhoto,
  type GalleryReaction,
  type ReactionCounts,
} from "@/lib/pet-gallery";
import { formatPetDate } from "@/lib/format";
import { zagrebDay } from "@/lib/time";
import { petGallery } from "@/messages/hr/pet-gallery";
import { petPhotos } from "@/messages/hr/pet-photos";

/** Čista logika galerije: omjeri i mjesta slika, provjera komentara i čitanje odgovora poslužitelja. */

/** Najviši (4:5) i najširi (2:1) omjer na kartici; ostalo se obreže, da jedna slika ne zauzme cijeli zaslon. */
const MIN_RATIO = 4 / 5;
const MAX_RATIO = 2;

type Dimensions = Pick<GalleryPhoto, "width" | "height">;

export function photoRatio({ width, height }: Dimensions): number {
  return width > 0 && height > 0 ? width / height : 1;
}

export function cardRatio(photo: Dimensions): number {
  return Math.min(MAX_RATIO, Math.max(MIN_RATIO, photoRatio(photo)));
}

/** Najdulja stranica svake inačice (`src/server/memorials/photos.ts`). */
const LONGEST_SIDE = { thumb: 480, medium: 1200, full: 2000 } as const;

export function variantSize({ width, height }: Dimensions, size: keyof typeof LONGEST_SIDE): Dimensions {
  const scale = Math.min(1, LONGEST_SIDE[size] / Math.max(width, height, 1));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

/** `srcset` sa stvarnim širinama inačica: uspravna fotografija od 480 px široka je 360 px, a ne 480. */
export function photoSrcSet(photo: Pick<GalleryPhoto, "no" | "width" | "height">, sizes: ReadonlyArray<keyof typeof LONGEST_SIDE>): string {
  return sizes.map((size) => `${galleryImageSrc(photo.no, size)} ${variantSize(photo, size).width}w`).join(", ");
}

/**
 * Raspored bez rupa na računalu: mreža ima retke od 8 px, a kartica ih zauzme koliko joj treba. Pregledavanje
 * redom kojim su fotografije u stranici zato ostaje isto kao na mobitelu, od najnovije.
 */
export const GRID_ROW = 8;
export const GRID_GAP = 24;
/** Širina stupca kad su dva (tablet) i kad su tri (računalo). */
const COLUMN = { two: 352, three: 312 } as const;

export function rowSpan(height: number): number {
  return Math.ceil((height + GRID_GAP) / GRID_ROW);
}

/** Procjena prije nego što se kartica izmjeri u pregledniku, da se raspored pri učitavanju ne pomakne. */
export function estimateSpans(card: { ratio: number; name: string; sentence: string; extra: number }): { two: number; three: number } {
  const estimate = (width: number) => {
    const text = width - 40;
    const nameLines = Math.ceil((card.name.length * 13) / text);
    const sentenceLines = Math.ceil((card.sentence.length * 8.2) / text);
    return rowSpan(width / card.ratio + nameLines * 30 + sentenceLines * 22 + card.extra);
  };
  return { two: estimate(COLUMN.two), three: estimate(COLUMN.three) };
}

/** Dan objave po hrvatskom vremenu, npr. „27. prosinca 2026.”. */
export function dayText(iso: string): string {
  return formatPetDate(zagrebDay(new Date(iso))) ?? "";
}

/** Naslov i tekst uz poveznicu. Ime ljubimca u njima ne stoji, jer popis i obrazac čita mjerenje, a s njim i vanjske poveznice. */
export function shareProps({ no, living }: Pick<GalleryPhoto, "no" | "living">): { path: string; title: string; text: string } {
  const { share } = petGallery.photo;
  return { path: galleryPhotoPath(no), title: petPhotos.page.title, text: living ? share.living : share.gone };
}

/** Greška komentara uz polje kojem pripada; bez greške je prazno. */
export type CommentErrors = { author?: CommentProblem; text?: CommentProblem };

export function commentErrors(author: unknown, text: unknown): CommentErrors {
  const errors: CommentErrors = {};
  const name = checkPublicName(author);
  if (!name.ok) errors.author = name.reason === "blocked" ? "blocked" : "author";
  // Tekst se provjerava uz ispravno ime, da se obje greške vide odjednom.
  const body = checkGalleryComment("Ana", text);
  if (!body.ok) errors.text = body.reason;
  return errors;
}

const COMMENT_PROBLEMS = ["author", "empty", "long", "blocked"] as const;
export type CommentFailure = CommentProblem | "rate" | "missing" | "failed";

function record(value: unknown): Record<string, unknown> {
  return typeof value === "object" && value !== null ? (value as Record<string, unknown>) : {};
}

/** Odgovor koji nije naš (stranica posrednika, prekinuta veza) vrijedi kao neuspjelo slanje. */
export function readCommentAnswer(body: unknown): { comment: GalleryComment } | { error: CommentFailure } {
  const answer = record(body);
  const { id, author, text, createdAt } = record(answer.comment);
  if (typeof id === "string" && typeof author === "string" && typeof text === "string" && typeof createdAt === "string") {
    return { comment: { id, author, text, createdAt } };
  }
  const known = [...COMMENT_PROBLEMS, "rate", "missing"] as const;
  return { error: known.find((key) => key === answer.error) ?? "failed" };
}

export function readCounts(value: unknown): ReactionCounts | null {
  const counts = record(value);
  const valid = GALLERY_REACTIONS.every((kind) => typeof counts[kind] === "number");
  return valid ? (Object.fromEntries(GALLERY_REACTIONS.map((kind) => [kind, counts[kind]])) as ReactionCounts) : null;
}

/** Brojevi odmah nakon dodira, prije odgovora poslužitelja. */
export function toggledCounts(counts: ReactionCounts, kind: GalleryReaction, on: boolean): ReactionCounts {
  return { ...counts, [kind]: Math.max(0, counts[kind] + (on ? 1 : -1)) };
}

/** Što je na ovom uređaju označeno, po broju fotografije. */
export type MarkedReactions = Record<string, GalleryReaction[]>;

/** Dovoljno za svakoga, a zapis ostaje malen. */
const MAX_REMEMBERED = 300;

export function parseMarked(raw: string | null): MarkedReactions {
  try {
    return Object.fromEntries(
      Object.entries(record(JSON.parse(raw ?? "{}"))).flatMap(([no, kinds]) => {
        const valid = Array.isArray(kinds) ? kinds.filter(isGalleryReaction) : [];
        return valid.length > 0 ? [[no, valid]] : [];
      }),
    );
  } catch {
    return {};
  }
}

export function withMarked(marked: MarkedReactions, no: number, kind: GalleryReaction, on: boolean): MarkedReactions {
  const kinds = (marked[no] ?? []).filter((item) => item !== kind);
  const next: MarkedReactions = { ...marked, [no]: on ? [...kinds, kind] : kinds };
  if (next[no].length === 0) delete next[no];
  // Ključevi koji su cijeli brojevi uvijek su poredani od najmanjeg, pa prvo otpadaju najstarije fotografije.
  return Object.fromEntries(Object.entries(next).slice(-MAX_REMEMBERED));
}
