import type { Route } from "next";
import Link from "next/link";
import { AttributedLink } from "@/components/attributed-link";
import { topicPath } from "@/components/content/article-card";
import { ArticleBody } from "@/components/content/article-body";
import { FactsBar } from "@/components/content/facts-bar";
import { extractCallouts } from "@/lib/content/callouts";
import { CtaBlock } from "@/components/content/cta-block";
import { CorrectionReport } from "@/components/corrections/correction-report";
import { ArrowRightIcon, CheckIcon } from "@/components/icons";
import { Eyebrow } from "@/components/ui/card";
import { extractHeadings, type ArticleHeading } from "@/lib/content/headings";
import { hubPath, hubsForArticle } from "@/lib/content/hubs";
import { usefulLinkHref, usefulLinks } from "@/lib/content/useful";
import type { ArticleSummary, ArticleView as ArticleViewData } from "@/lib/content/types";
import { formatDateTime, formatPetDate } from "@/lib/format";
import { fill } from "@/lib/text";
import { content } from "@/messages/hr/content";
import { CORRECTION_DISCOUNT_PCT } from "@/server/corrections";
import { ShareSheet } from "@/components/share-sheet";
import { share } from "@/messages/hr/share";

/**
 * Članak onako kako ga vidi čitatelj: naslov, uvod, tekst s prodajnim sekcijama, izvori i povezani
 * članci. Javna stranica i pregled nacrta u adminu koriste istu komponentu, pa izgledaju jednako.
 */

const t = content.article;

/** Poveznica izvora samo ako je adresa http(s); sve ostalo ostaje običan tekst. */
function safeSourceUrl(value: string): string | null {
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:" ? url.toString() : null;
  } catch {
    return null;
  }
}

function Sources({ sources }: { sources: ArticleViewData["sources"] }) {
  if (sources.length === 0) {
    return null;
  }
  return (
    <details className="rounded-3xl bg-white p-4 text-sm leading-snug sm:p-5">
      <summary className="flex min-h-11 cursor-pointer items-center font-bold">
        {fill(t.sourcesCount, { count: sources.length })}
      </summary>
      <ol className="mt-2 flex list-decimal flex-col gap-2 pl-5 marker:text-plum-soft">
        {sources.map((source) => {
          const url = safeSourceUrl(source.url);
          const accessed = formatPetDate(source.accessedOn, "day");
          return (
            <li key={source.id} className="[overflow-wrap:anywhere]">
              {source.publisher ? <span className="font-bold">{source.publisher}: </span> : null}
              {url ? (
                <a
                  href={url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-teal underline underline-offset-2 hover:text-teal-deep"
                >
                  {source.title}
                  <span className="sr-only"> ({t.newTab})</span>
                </a>
              ) : (
                <span>{source.title}</span>
              )}
              {accessed ? <span className="text-plum-soft">, {fill(t.accessed, { date: accessed })}</span> : null}
            </li>
          );
        })}
      </ol>
    </details>
  );
}

function Related({ articles }: { articles: readonly ArticleSummary[] }) {
  if (articles.length === 0) {
    return null;
  }
  return (
    <nav aria-labelledby="povezano" className="flex flex-col gap-3 border-t-2 border-line pt-8">
      <h2 id="povezano" className="font-display text-2xl font-extrabold">
        {t.related}
      </h2>
      <ul className="flex flex-col gap-3">
        {articles.map((article) => (
          <li key={article.id}>
            <Link
              href={`/vodic/${article.slug}` as Route}
              className="group flex min-h-14 items-center justify-between gap-3 rounded-3xl bg-white p-5 text-plum no-underline"
            >
              <span className="flex min-w-0 flex-col gap-1">
                <span className="font-display text-lg font-extrabold leading-snug group-hover:underline">
                  {article.title}
                </span>
                {article.excerpt ? (
                  <span className="line-clamp-2 text-[15px] leading-snug text-plum-soft">{article.excerpt}</span>
                ) : null}
              </span>
              <ArrowRightIcon size={20} className="shrink-0 text-teal" />
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/** Poveznica na stranicu zdravlja pasa ili mačaka na dnu zdravstvenih članaka. */
function HubLinks({ article }: { article: ArticleViewData }) {
  const hubs = hubsForArticle(article);
  if (hubs.length === 0) return null;
  return (
    <nav aria-label={content.guide.hubs.tileTitle} className="flex flex-wrap gap-2">
      {hubs.map((hub) => (
        <Link
          key={hub}
          href={hubPath(hub) as Route}
          className="inline-flex min-h-12 items-center gap-2 rounded-full bg-mint px-5 font-bold text-teal-deep no-underline hover:bg-butter"
        >
          {fill(content.guide.hubs.linkFromArticle, { title: content.guide.hubs.pages[hub].title })}
          <ArrowRightIcon size={18} />
        </Link>
      ))}
    </nav>
  );
}

function Toc({ headings }: { headings: ArticleHeading[] }) {
  if (headings.length < 3) {
    return null;
  }
  return (
    <nav aria-labelledby="sadrzaj" className="rounded-3xl bg-mint p-5">
      <h2 id="sadrzaj" className="font-display text-xl font-extrabold">
        {t.toc}
      </h2>
      <ol className="mt-2 flex list-decimal flex-col pl-5 marker:font-bold">
        {headings.map((heading) => (
          <li key={heading.id}>
            <a href={`#${heading.id}`} className="flex min-h-11 items-center text-[15px] font-semibold text-plum underline-offset-4 hover:underline">
              {heading.text}
            </a>
          </li>
        ))}
      </ol>
    </nav>
  );
}

/** Poveznice prema temi članka: zdravstveni članak ne nudi sućut ni spomen (vidi `usefulLinks`). */
function More({ article }: { article: ArticleViewData }) {
  const links = usefulLinks(article);
  if (links.length === 0) {
    return null;
  }
  return (
    <nav aria-labelledby="korisno" className="flex flex-col gap-3">
      <h2 id="korisno" className="font-display text-2xl font-extrabold">
        {t.more.title}
      </h2>
      <ul className="grid gap-3 sm:grid-cols-2">
        {links.map((key) => (
          <li key={key}>
            <AttributedLink
              href={usefulLinkHref(key, article.slug)}
              className="flex h-full min-h-14 flex-col justify-center gap-1 rounded-3xl bg-white p-4 text-plum no-underline hover:bg-butter"
            >
              <span className="font-bold">{t.more.items[key].label}</span>
              <span className="text-sm text-plum-soft">{t.more.items[key].body}</span>
            </AttributedLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}

export function ArticleView({
  article,
  related,
}: {
  article: ArticleViewData;
  related: readonly ArticleSummary[];
}) {
  const hasBody = article.bodyMd.trim() !== "";
  return (
    <article className="flex flex-col gap-8">
      <header className="flex flex-col gap-4">
        <Link href="/vodic" className="flex min-h-11 items-center self-start text-[15px] font-semibold">
          ← {t.back}
        </Link>
        <Eyebrow>
          <Link href={topicPath(article.cluster)} className="inline-flex min-h-11 items-center text-terracotta-deep no-underline hover:underline">
            {content.guide.clusters[article.cluster].name}
          </Link>
        </Eyebrow>
        <h1 className="text-4xl font-extrabold leading-[1.1] [overflow-wrap:anywhere] sm:text-5xl">{article.title}</h1>
        {article.excerpt ? <p className="text-xl leading-relaxed text-plum-soft">{article.excerpt}</p> : null}
        <div className="flex flex-col gap-1.5 text-[15px] text-plum-soft">
          <p>{fill(t.updated, { date: formatDateTime(article.updatedAt) })}</p>
          {article.vetReviewedBy && article.vetReviewedAt ? (
            <p className="flex items-start gap-2 font-semibold text-teal-deep">
              <CheckIcon size={20} className="mt-0.5 shrink-0" />
              <span>
                {fill(t.reviewed, { name: article.vetReviewedBy, date: formatDateTime(article.vetReviewedAt) })}
              </span>
            </p>
          ) : null}
        </div>
      </header>

      {article.needsVetReview && !article.vetReviewedBy ? (
        <p role="note" className="rounded-3xl border-2 border-sun bg-butter p-4 text-[15px] font-medium leading-snug">
          {t.notReviewed}
        </p>
      ) : null}

      {hasBody ? <Toc headings={extractHeadings(article.bodyMd)} /> : null}

      {hasBody ? (
        <FactsBar
          items={extractCallouts(article.bodyMd).filter(
            (item) => (item.kind === "cinjenica" || item.kind === "savjet") && item.text !== "",
          )}
        />
      ) : null}

      {hasBody ? <ArticleBody markdown={article.bodyMd} slug={article.slug} cta={article.cta} /> : null}

      {hasBody && article.cta.end ? (
        <CtaBlock block={article.cta.end} articleSlug={article.slug} id="sekcija-end" />
      ) : null}

      <HubLinks article={article} />
      <Related articles={related} />
      <More article={article} />
      <Sources sources={article.sources} />
      <Link href="/o-nama#clanci" className="inline-flex min-h-11 items-center self-start text-sm font-bold underline underline-offset-4 hover:text-teal-deep">
        {t.howMade}
      </Link>
      <ShareSheet path={`/vodic/${article.slug}`} title={article.title} text={fill(share.texts.article, { title: article.title })} variant="secondary" className="self-start" />
      <CorrectionReport percent={CORRECTION_DISCOUNT_PCT} subject={article.title} />
    </article>
  );
}
