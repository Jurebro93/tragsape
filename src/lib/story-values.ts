import type { StoryErrors } from "@/lib/validation";

/** Polja drugog koraka onako kako stoje u obrascu. */
export type StoryValues = {
  dedication: string;
  story: string;
  nicknames: string;
  traits: string;
  toy: string;
  treat: string;
  place: string;
  habits: string;
  video: string;
};

type StoryKey = keyof StoryValues;

function toList(value: string): string[] {
  return value
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}

/** Pretvara vrijednosti obrasca u oblik koji sprema baza. */
function toPatch(values: StoryValues) {
  return {
    dedication: values.dedication,
    story_md: values.story,
    nicknames: toList(values.nicknames),
    traits: toList(values.traits),
    favorite_toy: values.toy,
    favorite_treat: values.treat,
    favorite_place: values.place,
    funny_habits: values.habits,
    video_url: values.video,
  };
}

const COLUMNS: Record<StoryKey, keyof ReturnType<typeof toPatch>> = {
  dedication: "dedication",
  story: "story_md",
  nicknames: "nicknames",
  traits: "traits",
  toy: "favorite_toy",
  treat: "favorite_treat",
  place: "favorite_place",
  habits: "funny_habits",
  video: "video_url",
};

const KEYS = Object.keys(COLUMNS) as StoryKey[];

/**
 * Samo polja koja je korisnik promijenio od zadnjeg poznatog stanja u bazi. Neizmijenjeno polje se
 * nikad ne šalje: obrazac može biti stariji od baze (suradnik, drugi uređaj, pomoćnik za priču), pa bi
 * slanje svih polja tiho vratilo staru priču.
 */
export function changedStoryFields(values: StoryValues, saved: StoryValues): Partial<ReturnType<typeof toPatch>> {
  const patch = toPatch(values);
  return Object.fromEntries(
    KEYS.filter((key) => values[key] !== saved[key]).map((key) => [COLUMNS[key], patch[COLUMNS[key]]]),
  );
}

/** Novo stanje iz baze ulazi u polja koja korisnik nije dirao; započet unos ostaje. */
export function mergeStoryValues(values: StoryValues, saved: StoryValues, next: StoryValues): StoryValues {
  return Object.fromEntries(
    KEYS.map((key) => [key, values[key] === saved[key] ? next[key] : values[key]]),
  ) as StoryValues;
}

export type StoryFieldErrors = Partial<Record<StoryKey, string>>;

/** Greške po stupcima iz baze, vraćene uz polja obrasca. */
export function storyFieldErrors(errors: StoryErrors): StoryFieldErrors {
  return Object.fromEntries(KEYS.flatMap((key) => (errors[COLUMNS[key]] ? [[key, errors[COLUMNS[key]]]] : [])));
}

/** Što je nakon djelomičnog spremanja u bazi: poslano, osim polja koja nisu prošla provjeru. */
export function storedStoryValues(sent: StoryValues, saved: StoryValues, errors: StoryFieldErrors): StoryValues {
  return Object.fromEntries(KEYS.map((key) => [key, errors[key] ? saved[key] : sent[key]])) as StoryValues;
}
