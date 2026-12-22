"use client";

import type { Route } from "next";
import Link from "next/link";
import { useId, useState, type ReactNode } from "react";
import { ArrowRightIcon } from "@/components/icons";
import { Input } from "@/components/ui/field";
import { searchTitles, type SearchableArticle } from "@/lib/content/title-search";
import { plural } from "@/lib/text";
import type { content } from "@/messages/hr/content";

/**
 * Pretraga članaka teme po naslovu. Radi u pregledniku: upit se nikamo ne šalje i ne ulazi u adresu, pa
 * ne nastaju nove adrese za tražilice. Dok upita nema, vide se područja (`children`), koja su cijela u
 * HTML-u s poslužitelja. Tekstovi dolaze kroz `labels` da se sve poruke Vodiča ne šalju u preglednik.
 */
export function TopicSearch({
  articles,
  labels: t,
  children,
}: {
  articles: SearchableArticle[];
  labels: Pick<typeof content.guide.topic, "searchLabel" | "searchPlaceholder" | "searchCount" | "searchEmpty">;
  children: ReactNode;
}) {
  const id = useId();
  const [query, setQuery] = useState("");
  const found = searchTitles(articles, query);

  return (
    <>
      <section aria-label={t.searchLabel} className="flex flex-col gap-3 rounded-3xl bg-white p-5">
        <label htmlFor={`${id}-upit`} className="flex flex-col gap-1.5 text-[15px] font-bold">
          {t.searchLabel}
          <Input
            id={`${id}-upit`}
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={t.searchPlaceholder}
            autoComplete="off"
            className="font-normal"
          />
        </label>
        {/* Element postoji i prije upita, da čitač zaslona najavi promjenu. */}
        <p role="status" className="text-[15px] text-plum-soft empty:-mt-3">
          {found === null ? null : found.length === 0 ? t.searchEmpty : plural(found.length, t.searchCount)}
        </p>
        {found && found.length > 0 ? (
          <ul className="flex flex-col">
            {found.map((article) => (
              <li key={article.slug} className="border-t border-line first:border-t-0">
                <Link
                  href={`/vodic/${article.slug}` as Route}
                  className="flex min-h-12 items-center justify-between gap-3 py-2 font-semibold leading-snug text-plum no-underline hover:underline"
                >
                  {article.title}
                  <ArrowRightIcon size={18} className="shrink-0 text-teal" />
                </Link>
              </li>
            ))}
          </ul>
        ) : null}
      </section>
      <div hidden={found !== null} className="flex flex-col gap-10">
        {children}
      </div>
    </>
  );
}
