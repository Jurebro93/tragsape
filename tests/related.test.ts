import { describe, expect, it } from "vitest";
import { articleArea } from "@/lib/content/hubs";
import { pickRelated } from "@/lib/content/related";
import type { ArticleSummary } from "@/lib/content/types";
import { mergedArticles, readArticleFiles } from "./helpers/article-files";

/** „Iz iste teme” nad stvarnim člancima iz content/clanci: ista životinja, isto područje, ravnomjerno. */

const files = readArticleFiles();
const find = (slug: string) => {
  const article = files.find((item) => item.slug === slug);
  if (!article) throw new Error(`Nema članka ${slug}`);
  return article;
};
const slugs = (articles: ArticleSummary[]) => articles.map((article) => article.slug);
/** Prazan popis životinja znači članak za sve ljubimce. */
const about = (article: ArticleSummary, animal: string) => article.animals.length === 0 || article.animals.includes(animal);

describe("„Iz iste teme” nad stvarnim člancima", () => {
  it("nudi do tri različita članka iste teme, nikad sam članak", () => {
    for (const article of files) {
      const related = pickRelated(files, article);
      expect(related.length, article.slug).toBeLessThanOrEqual(3);
      expect(new Set(slugs(related)).size, article.slug).toBe(related.length);
      expect(slugs(related), article.slug).not.toContain(article.slug);
      expect(related.every((item) => item.cluster === article.cluster), article.slug).toBe(true);
    }
  });

  it("uz članak o psu nema članaka samo o mački, a uz članak o mački nema članaka samo o psu", () => {
    for (const animal of ["pas", "macka"]) {
      for (const article of files.filter((item) => item.animals.join() === animal)) {
        for (const item of pickRelated(files, article)) {
          expect(about(item, animal), `${article.slug} → ${item.slug}`).toBe(true);
        }
      }
    }
  });

  it("uz članak za psa i mačku ima i nešto za vlasnika psa i nešto za vlasnika mačke", () => {
    for (const article of files.filter((item) => item.cluster === "zdravlje" && item.animals.join() === "pas,macka")) {
      const related = pickRelated(files, article);
      for (const animal of ["pas", "macka"]) {
        expect(related.some((item) => about(item, animal)), `${article.slug}: ${animal}`).toBe(true);
      }
    }
  });

  it("članak iz drugog područja dolazi tek kad u istom više nema odgovarajućih", () => {
    for (const article of files) {
      const area = articleArea(article);
      const related = pickRelated(files, article);
      const available = files.filter(
        (item) =>
          item.slug !== article.slug &&
          item.cluster === article.cluster &&
          articleArea(item) === area &&
          (article.animals.length === 0 || item.animals.length === 0 || item.animals.some((animal) => article.animals.includes(animal))),
      ).length;
      expect(related.filter((item) => articleArea(item) === area), article.slug).toHaveLength(Math.min(3, available));
    }
    expect(slugs(pickRelated(files, find("macka-ne-jede-zasto-je-to-hitno")))).toEqual([
      "macka-povraca-uzroci-i-kada-veterinaru",
      "proljev-kod-macke-sto-uciniti",
      "zatvor-kod-psa-i-macke",
    ]);
  });

  it("poveznice su raspoređene po svim člancima o zdravlju pasa i mačaka", () => {
    const inbound = new Map<string, number>();
    for (const article of files) {
      for (const item of pickRelated(files, article)) inbound.set(item.slug, (inbound.get(item.slug) ?? 0) + 1);
    }
    const health = files.filter((item) => item.cluster === "zdravlje" && (about(item, "pas") || about(item, "macka")));
    for (const article of health) {
      expect(inbound.get(article.slug) ?? 0, article.slug).toBeGreaterThanOrEqual(1);
      expect(inbound.get(article.slug) ?? 0, article.slug).toBeLessThanOrEqual(9);
    }
  });

  it("izbor ne ovisi o redu kojim su članci zadani", () => {
    const reversed = [...files].reverse();
    for (const article of files) {
      expect(slugs(pickRelated(reversed, article)), article.slug).toEqual(slugs(pickRelated(files, article)));
    }
  });

  it("spojeni članak se ne nudi ni kad je u bazi još objavljen", () => {
    const withMerged = [
      ...files,
      ...Object.entries(mergedArticles()).map(([from, to]) => ({ ...find(to), id: from, slug: from })),
    ];
    const merged = new Set(Object.keys(mergedArticles()));
    expect(merged.size).toBeGreaterThan(0);
    for (const article of files) {
      for (const slug of slugs(pickRelated(withMerged, article))) expect(merged.has(slug), `${article.slug} → ${slug}`).toBe(false);
    }
  });
});
