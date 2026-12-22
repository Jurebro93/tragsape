import { z } from "zod";
import type { DatePrecision } from "@/lib/format";
import { SPECIES_KEYS } from "@/lib/species";
import { DEDICATION_MAX } from "@/lib/memorial";
import { fill } from "@/lib/text";
import { zagrebDay } from "@/lib/time";
import { parseVideoUrl } from "@/lib/video";
import { validation as t } from "@/messages/hr/validation";

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, fill(t.tooLong, { max }))
    .transform((value) => (value === "" ? null : value))
    .nullable()
    .optional();

export type DateParts = { day?: string; month?: string; year?: string };
export type ParsedDate = { date: string | null; precision: DatePrecision };

/**
 * Datum iz tri polja. Vlasnik često zna samo godinu ili mjesec, pa se sprema i preciznost.
 * Vraća grešku za nemoguć datum, datum u budućnosti ili godinu prije 1950. „Budućnost” je sve iza
 * današnjeg dana u Zagrebu, pa se datum odmah nakon ponoći može upisati.
 */
export function parseDateParts(parts: DateParts, now: Date = new Date()): ParsedDate | { error: string } {
  const year = (parts.year ?? "").trim();
  const month = (parts.month ?? "").trim();
  const day = (parts.day ?? "").trim();
  if (year === "" && month === "" && day === "") {
    return { date: null, precision: "day" };
  }
  if (!/^\d{4}$/.test(year)) {
    return { error: "Upiši godinu s četiri znamenke." };
  }
  const y = Number(year);
  const today = zagrebDay(now);
  if (y < 1950 || year > today.slice(0, 4)) {
    return { error: "Provjeri godinu." };
  }
  if (month === "") {
    if (day !== "") {
      return { error: "Uz dan odaberi i mjesec." };
    }
    return { date: `${year}-01-01`, precision: "year" };
  }
  const m = Number(month);
  if (!Number.isInteger(m) || m < 1 || m > 12) {
    return { error: "Provjeri mjesec." };
  }
  const mm = String(m).padStart(2, "0");
  if (day === "") {
    if (`${year}-${mm}` > today.slice(0, 7)) {
      return { error: "Datum ne može biti u budućnosti." };
    }
    return { date: `${year}-${mm}-01`, precision: "month" };
  }
  const d = Number(day);
  const candidate = new Date(Date.UTC(y, m - 1, d));
  if (!Number.isInteger(d) || candidate.getUTCMonth() !== m - 1 || candidate.getUTCDate() !== d) {
    return { error: "Taj datum ne postoji." };
  }
  const date = `${year}-${mm}-${String(d).padStart(2, "0")}`;
  if (date > today) {
    return { error: "Datum ne može biti u budućnosti." };
  }
  return { date, precision: "day" };
}

/** Obrnuto: datum iz baze u tri polja obrasca. */
export function toDateParts(date: string | null, precision: DatePrecision): Required<DateParts> {
  if (!date) {
    return { day: "", month: "", year: "" };
  }
  const [year, month, day] = date.split("-");
  return {
    year,
    month: precision === "year" ? "" : String(Number(month)),
    day: precision === "day" ? String(Number(day)) : "",
  };
}

export const petBasicsSchema = z.object({
  name: z.string().trim().min(1, "Upiši ime ljubimca.").max(60),
  species: z.enum(SPECIES_KEYS, "Odaberi vrstu."),
  breed: optionalText(80),
  sex: z
    .enum(["m", "z", ""])
    .transform((value) => (value === "" ? null : value))
    .optional(),
});

const stringList = (maxItems: number, maxLength: number, messages: { item: string; count: string }) =>
  z
    .array(z.string().trim().min(1).max(maxLength, fill(messages.item, { max: maxLength })))
    .max(maxItems, fill(messages.count, { max: maxItems }))
    .transform((items) => Array.from(new Set(items)));

/** Polja drugog koraka. Sva su neobavezna; sprema se samo ono što je poslano. */
export const storyPatchSchema = z
  .object({
    dedication: optionalText(DEDICATION_MAX),
    story_md: optionalText(20000),
    nicknames: stringList(8, 40, t.nicknames),
    traits: stringList(12, 40, t.traits),
    favorite_toy: optionalText(120),
    favorite_treat: optionalText(120),
    favorite_place: optionalText(120),
    funny_habits: optionalText(600),
    video_url: z
      .string()
      .trim()
      .max(300, fill(t.tooLong, { max: 300 }))
      .transform(withHttps)
      .refine((value) => value === "" || isSupportedVideoUrl(value), "Podržane su poveznice s YouTubea i Vimea.")
      .transform((value) => (value === "" ? null : value))
      .nullable(),
    guestbook_mode: z.enum(["premoderate", "open", "off"]),
  })
  .partial();

export type StoryPatch = z.infer<typeof storyPatchSchema>;
export type StoryErrors = Partial<Record<keyof StoryPatch, string>>;

/**
 * Provjera drugog koraka polje po polje: jedno neispravno polje ne smije zaustaviti spremanje
 * ostalih. Vraća ispravne vrijednosti za spremanje i poruku za svako polje koje nije prošlo.
 */
export function parseStoryPatch(patch: unknown): { values: StoryPatch; errors: StoryErrors } {
  const input = typeof patch === "object" && patch !== null ? (patch as Record<string, unknown>) : {};
  const values: Record<string, unknown> = {};
  const errors: StoryErrors = {};
  for (const key of Object.keys(storyPatchSchema.shape) as Array<keyof StoryPatch>) {
    if (input[key] === undefined) {
      continue;
    }
    const parsed = storyPatchSchema.shape[key].safeParse(input[key]);
    if (parsed.success) {
      values[key] = parsed.data;
    } else {
      errors[key] = parsed.error.issues[0]?.message ?? t.field;
    }
  }
  return { values: values as StoryPatch, errors };
}

/** Poveznica zalijepljena bez protokola („youtube.com/watch?v=…”) dobiva https://. */
function withHttps(value: string): string {
  return value === "" || /^[a-z][a-z0-9+.-]*:/i.test(value) ? value : `https://${value}`;
}

/**
 * Video je samo poveznica; ugrađujemo jedino YouTube i Vimeo. Prolazi samo poveznica koju stranica
 * spomena zna prikazati, pa vlasnik ne može spremiti video koji se posjetiteljima ne bi vidio.
 */
export function isSupportedVideoUrl(value: string): boolean {
  return parseVideoUrl(value) !== null;
}

export const emailSchema = z.email("Provjeri e-mail adresu.").max(254);

export const guestbookSchema = z.object({
  memorialId: z.uuid(),
  name: z.string().trim().min(1, "Upiši svoje ime.").max(60),
  message: z.string().trim().min(2, "Napiši poruku.").max(1000),
  email: z.union([z.literal(""), emailSchema]).optional(),
  shareKey: z.string().max(64).nullable().optional(),
  // Zamka za robote: ljudi ovo polje ne vide i ostavljaju ga praznim.
  website: z.string().max(0).optional(),
  /** Koliko je obrazac bio otvoren; mjeri preglednik, pa sat uređaja ne smeta. */
  elapsedMs: z.number().int().min(0),
});

export const reportSchema = z.object({
  targetType: z.enum(["memorial", "guestbook_entry", "gesture", "photo"]),
  targetId: z.uuid(),
  memorialId: z.uuid(),
  reason: z.enum(["neprimjereno", "spam", "tudji_sadrzaj", "drugo"]),
  details: z.string().trim().max(1000).optional(),
  email: z.union([z.literal(""), emailSchema]).optional(),
  website: z.string().max(0).optional(),
});
