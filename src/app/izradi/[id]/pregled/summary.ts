import type { MemorialView } from "@/lib/memorial";
import { fill, plural } from "@/lib/text";
import { wizard } from "@/messages/hr/wizard";

/**
 * Činjenice za pregled prije objave: što je u nacrtu spremljeno, što od toga pokazuje tek Memorijal
 * i koja su mjesta Memorijala još prazna. Čista logika, bez I/O; ništa se ne izmišlja, samo se
 * nabraja ono što je vlasnik upisao.
 */

const t = wizard.review;

export type PlaceholderKey = keyof Omit<typeof t.placeholders, "title" | "intro" | "example">;

export type ReviewSummary = {
  /** „Spremljeno: 2 fotografije, posveta i priča.” */
  saved: string;
  /** Što se vidi u besplatnom spomenu. */
  freeShows: string;
  /** Što od spremljenog pokazuje tek Memorijal; null kad takvog sadržaja nema. */
  paidShows: string | null;
  /** Mjesta Memorijala koja su u ovom nacrtu još prazna. */
  empty: PlaceholderKey[];
};

/** Hrvatsko nabrajanje: „a”, „a i b”, „a, b i c”. */
export function joinList(items: string[]): string {
  if (items.length <= 1) {
    return items[0] ?? "";
  }
  return `${items.slice(0, -1).join(", ")} i ${items[items.length - 1]}`;
}

export function summarizeReview(view: MemorialView): ReviewSummary {
  const m = view.memorial;
  const hasStory = Boolean(m.storyMd?.trim());
  const hasCharacter =
    m.traits.length > 0 ||
    m.nicknames.length > 0 ||
    Boolean(m.favoriteToy || m.favoriteTreat || m.favoritePlace || m.funnyHabits);
  const hasVideo = Boolean(m.videoUrl);

  const saved: string[] = [];
  if (view.photos.length > 0) {
    saved.push(plural(view.photos.length, t.saved.photos));
  }
  if (m.dedication?.trim()) {
    saved.push(t.saved.dedication);
  }
  const paidOnly: string[] = [];
  if (hasStory) {
    paidOnly.push(t.saved.story);
  }
  if (hasCharacter) {
    paidOnly.push(t.saved.character);
  }
  if (hasVideo) {
    paidOnly.push(t.saved.video);
  }
  saved.push(...paidOnly);

  const empty: PlaceholderKey[] = [];
  if (!hasStory) {
    empty.push("story");
  }
  if (!hasCharacter) {
    empty.push("character");
  }
  // Besplatni spomen prima dvije fotografije; galerija počinje od treće.
  if (view.photos.length <= 2) {
    empty.push("gallery");
  }
  if (view.timeline.length === 0) {
    empty.push("timeline");
  }
  if (view.letters.length === 0) {
    empty.push("letters");
  }

  return {
    saved: saved.length > 0 ? fill(t.saved.lead, { items: joinList(saved) }) : t.saved.empty,
    freeShows: t.saved.freeShows,
    paidShows: paidOnly.length > 0 ? fill(t.saved.paidShows, { items: joinList(paidOnly) }) : null,
    empty,
  };
}

/** Kod za popust iz poveznice: samo oblik koji kodovi stvarno imaju, inače se zanemaruje. */
export function promoFromQuery(value: string | string[] | undefined): string | null {
  if (typeof value !== "string") {
    return null;
  }
  const code = value.trim().toUpperCase();
  return /^[A-Z0-9][A-Z0-9-]{1,39}$/.test(code) ? code : null;
}
