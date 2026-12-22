"use client";

import type { Route } from "next";
import Link from "next/link";
import { useId, useMemo, useState } from "react";
import { Input } from "@/components/ui/field";
import { searchIndexKey, searchKey } from "@/lib/directory";
import { fill } from "@/lib/text";
import { directory as t } from "@/messages/hr/directory";

export type SearchItem = { id: string; name: string; city: string; county: string; kind: string };

const LIMIT = 30;

/** Pretraga po gradu ili nazivu, u pregledniku, bez slanja upita. */
export function VetSearch({ items }: { items: SearchItem[] }) {
  const id = useId();
  const [query, setQuery] = useState("");
  const indexed = useMemo(() => items.map((item) => ({ item, key: searchIndexKey(`${item.city} ${item.name} ${item.county}`) })), [items]);
  const words = searchKey(query).split(/\s+/).filter(Boolean);
  const matches = words.length === 0 || query.trim().length < 2 ? [] : indexed.filter(({ key }) => words.every((word) => key.includes(word)));

  return (
    <section aria-labelledby={`${id}-naslov`} className="flex flex-col gap-3 rounded-3xl bg-white p-5">
      <h2 id={`${id}-naslov`} className="font-display text-2xl font-extrabold">
        {t.vets.searchTitle}
      </h2>
      <label htmlFor={`${id}-upit`} className="flex flex-col gap-1.5 text-[15px] font-bold">
        {t.vets.searchLabel}
        <Input
          id={`${id}-upit`}
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={t.vets.searchPlaceholder}
          autoComplete="off"
          className="font-normal"
        />
      </label>
      {query.trim().length >= 2 ? (
        matches.length === 0 ? (
          <p role="status" className="text-[15px] text-plum-soft">
            {t.vets.searchEmpty}
          </p>
        ) : (
          <>
            <ul className="flex flex-col" aria-live="polite">
              {matches.slice(0, LIMIT).map(({ item }) => (
                <li key={item.id} className="border-t border-line first:border-t-0">
                  <Link
                    href={`/imenik/veterinar/${item.id}` as Route}
                    className="flex min-h-12 flex-col justify-center py-2 text-plum no-underline hover:underline"
                  >
                    <span className="font-semibold leading-snug">{item.name}</span>
                    <span className="text-[14px] text-plum-soft">
                      {item.kind} · {item.city}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
            {matches.length > LIMIT ? (
              <p className="text-[14px] text-plum-soft">{fill(t.vets.searchMore, { shown: LIMIT, count: matches.length })}</p>
            ) : null}
          </>
        )
      ) : null}
    </section>
  );
}
