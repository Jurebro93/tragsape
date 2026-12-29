import type { ArticleView } from "@/lib/content/types";
import { zagrebDay } from "@/lib/time";
import { common } from "@/messages/hr/common";

type ArticleFields = Pick<
  ArticleView,
  "slug" | "title" | "excerpt" | "seoDescription" | "publishedAt" | "updatedAt" | "vetReviewedBy" | "vetReviewedAt"
>;

/**
 * Strukturirani podaci članka (schema.org Article). Autor i izdavač su Trag šape kao organizacija, a slika
 * je ona koju članak već ima. Pregled veterinara navodi se samo kad je upisan, uz stranicu
 * (`mainEntityOfPage`), jer `reviewedBy` i `lastReviewed` pripadaju tipu WebPage, a ne Article.
 */
export function articleJsonLd(article: ArticleFields, siteUrl: string) {
  const url = `${siteUrl}/vodic/${article.slug}`;
  const organization = {
    "@type": "Organization",
    name: common.brand,
    url: siteUrl,
    logo: `${siteUrl}/brand/trag-sape-profilna.png`,
  };
  const review =
    article.vetReviewedBy && article.vetReviewedAt
      ? {
          reviewedBy: { "@type": "Person", name: article.vetReviewedBy },
          lastReviewed: zagrebDay(new Date(article.vetReviewedAt)),
        }
      : {};
  return {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: article.title,
    description: article.seoDescription ?? article.excerpt ?? undefined,
    image: `${url}/opengraph-image`,
    datePublished: article.publishedAt ?? undefined,
    dateModified: article.updatedAt,
    inLanguage: "hr",
    url,
    mainEntityOfPage: { "@type": "WebPage", "@id": url, ...review },
    // Autor vodi na stranicu koja kaže tko stoji iza članaka i kako nastaju.
    author: { ...organization, url: `${siteUrl}/o-nama` },
    publisher: organization,
  };
}
