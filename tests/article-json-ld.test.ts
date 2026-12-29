import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { articleJsonLd } from "@/lib/content/json-ld";

const SITE = "https://tragsape.example";
const article = {
  slug: "zatvor-kod-psa-i-macke",
  title: "Zatvor kod psa i mačke",
  excerpt: "Sažetak.",
  seoDescription: null,
  publishedAt: "2026-12-01T08:00:00+00:00",
  updatedAt: "2026-12-10T08:00:00+00:00",
  vetReviewedBy: null,
  vetReviewedAt: null,
};

describe("strukturirani podaci članka", () => {
  it("imaju postojeću sliku članka, organizaciju kao autora i izdavača te datume, sve s apsolutnim adresama", () => {
    const data = articleJsonLd(article, SITE);
    expect(data.image).toBe(`${SITE}/vodic/zatvor-kod-psa-i-macke/opengraph-image`);
    expect(existsSync(new URL("../src/app/vodic/[slug]/opengraph-image.tsx", import.meta.url))).toBe(true);
    expect(data.author).toEqual({ "@type": "Organization", name: "Trag šape", url: `${SITE}/o-nama`, logo: `${SITE}/brand/trag-sape-profilna.png` });
    expect(data.publisher).toEqual({ ...data.author, url: SITE });
    expect(existsSync(new URL(`../public${data.author.logo.slice(SITE.length)}`, import.meta.url))).toBe(true);
    expect(data.datePublished).toBe(article.publishedAt);
    expect(data.dateModified).toBe(article.updatedAt);
  });

  it("bez upisanog pregleda nema ni traga o veterinaru", () => {
    for (const partial of [{}, { vetReviewedBy: "Ime Prezime" }, { vetReviewedAt: "2026-12-05T23:30:00+00:00" }]) {
      expect(JSON.stringify(articleJsonLd({ ...article, ...partial }, SITE))).not.toMatch(/review/i);
    }
  });

  it("upisani pregled stoji uz stranicu, s imenom i danom pregleda po hrvatskom vremenu", () => {
    const data = articleJsonLd({ ...article, vetReviewedBy: "Ime Prezime, dr. med. vet.", vetReviewedAt: "2026-12-05T23:30:00+00:00" }, SITE);
    expect(data.mainEntityOfPage).toEqual({
      "@type": "WebPage",
      "@id": `${SITE}/vodic/zatvor-kod-psa-i-macke`,
      reviewedBy: { "@type": "Person", name: "Ime Prezime, dr. med. vet." },
      lastReviewed: "2026-12-06",
    });
  });
});
