import merged from "../../../content/clanci/preusmjerenja.json";
import { articleArea } from "@/lib/content/hubs";
import type { ArticleSummary, Cluster } from "@/lib/content/types";

/** Barem jedna zajednička životinja; prazan popis znači sve ljubimce. */
function sharesAnimal(a: readonly string[], b: readonly string[]): boolean {
  return a.length === 0 || b.length === 0 || a.some((animal) => b.includes(animal));
}

/** Istim redom, ali tako da članak za psa i mačku prvo dobije po jedan za svaku životinju. */
function eachAnimalFirst(articles: readonly ArticleSummary[], animals: readonly string[]): ArticleSummary[] {
  const first = new Set<ArticleSummary>();
  for (const animal of animals.length > 0 ? animals : ["pas", "macka"]) {
    const match = articles.find((article) => !first.has(article) && sharesAnimal(article.animals, [animal]));
    if (match) first.add(match);
  }
  return [...first, ...articles.filter((article) => !first.has(article))];
}

/**
 * „Iz iste teme”: objavljeni članci iste teme o istoj životinji (pas uz psa, mačka uz mačku), prvo oni
 * iz istog područja (`hubs.ts`), a tek kad ih je premalo, i iz ostalih.
 *
 * Uzimaju se prvi iza samog članka u krugu poredanom po adresi. Zato je izbor isti pri svakom zahtjevu,
 * a poveznice se raspoređuju po svim člancima umjesto da sve vode na tri najnovija. Spojeni članci
 * (`preusmjerenja.json`) se preskaču jer im adresa vodi drugamo.
 */
export function pickRelated(
  published: readonly ArticleSummary[],
  current: { id: string; slug: string; cluster: Cluster; animals: readonly string[] },
  limit = 3,
): ArticleSummary[] {
  const others = published
    .filter(
      (article) =>
        article.cluster === current.cluster &&
        article.id !== current.id &&
        !Object.hasOwn(merged.map, article.slug) &&
        sharesAnimal(article.animals, current.animals),
    )
    .sort((a, b) => (a.slug < b.slug ? -1 : 1));
  const circle = [
    ...others.filter((article) => article.slug > current.slug),
    ...others.filter((article) => article.slug <= current.slug),
  ];
  const area = articleArea(current);
  return [
    ...eachAnimalFirst(circle.filter((article) => articleArea(article) === area), current.animals),
    ...circle.filter((article) => articleArea(article) !== area),
  ].slice(0, limit);
}
