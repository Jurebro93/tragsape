import { searchIndexKey, searchKey } from "@/lib/directory";

export type SearchableArticle = { slug: string; title: string; animals: readonly string[] };

/** Oblici koje naslov možda nema („Pas povraća” treba naći i upit „kod psa”). */
const ANIMAL_WORDS: Readonly<Record<string, string>> = {
  pas: "pas psa psu psi pse psima",
  macka: "macka macak",
};

const words = (key: string): string[] => key.split(/[^a-z0-9]+/).filter(Boolean);

/** Vezne riječi upita se preskaču: „povraćanje kod psa” treba naći i „Pas povraća”. */
const SKIPPED = new Set(["kod", "i", "u", "na", "od", "za", "s", "sa"]);

/** Česte riječi kojima se u drugom padežu mijenja osnova, pa zajednički početak nije dovoljan. */
const IRREGULAR: readonly (readonly string[])[] = [
  ["uho", "uha", "usi"],
  ["oko", "oka", "oci"],
  ["bubreg", "bubrezi"],
];

/**
 * Početak riječi zajednički njezinim oblicima: „mačka” nađe i „mačke” i „mački”, „krpeljima” i „krpelj”,
 * a „povraćanje” i „povraća”. Kratke riječi ostaju cijele.
 */
const stem = (word: string): string => {
  const base = word.replace(/^(.{4,})(?:nje|ima|ama)$/, "$1");
  return base === word && word.length > 3 ? word.replace(/[aeiou]+$/, "") : base;
};

const forms = (word: string): readonly string[] => IRREGULAR.find((list) => list.includes(word)) ?? [stem(word)];

/**
 * Članci čiji naslov sadrži sve riječi upita, bez obzira na kvačice, velika slova i redoslijed. Riječ se
 * traži od početka riječi u naslovu („pas” ne nalazi „bezopasna”). Upit bez ijedne prave riječi (kraći od dva
 * slova ili samo „kod”) daje `null`.
 */
export function searchTitles<T extends SearchableArticle>(articles: readonly T[], query: string): T[] | null {
  const wanted = words(searchKey(query)).filter((word) => !SKIPPED.has(word)).map(forms);
  if (wanted.flat().join("").length < 2) return null;
  return articles.filter((article) => {
    const animals = article.animals.map((animal) => ANIMAL_WORDS[animal] ?? "").join(" ");
    const own = words(`${searchIndexKey(article.title)} ${animals}`);
    return wanted.every((options) => own.some((candidate) => options.some((start) => candidate.startsWith(start))));
  });
}
