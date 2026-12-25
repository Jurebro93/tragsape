"use client";

import Link from "next/link";
import type { Route } from "next";
import { useMemo, useState } from "react";
import { PETAL_COLORS, type MeadowPetal, type MeadowSpecies } from "@/lib/meadow";
import { fill } from "@/lib/text";
import { meadow } from "@/messages/hr/meadow";

const t = meadow.all;
const STEP = 120;

/**
 * Popis svih cvjetova po abecedi. Platno je slika, pa tipkovnica i čitač zaslona do pojedinog imena dolaze ovuda.
 * Imena se crtaju tek kad se popis otvori, i to po dio, da stranica ostane lagana i kad ih je mnogo.
 */
export function FlowerList({ flowers }: { flowers: ReadonlyArray<{ number: number; name: string; species: MeadowSpecies; petal: MeadowPetal }> }) {
  const [open, setOpen] = useState(false);
  const [shown, setShown] = useState(STEP);
  const sorted = useMemo(() => {
    if (!open) return [];
    const order = new Intl.Collator("hr", { sensitivity: "base" });
    return [...flowers].sort((a, b) => order.compare(a.name, b.name) || a.number - b.number);
  }, [open, flowers]);

  if (flowers.length === 0) {
    return null;
  }
  return (
    <details onToggle={(event) => setOpen(event.currentTarget.open)} className="rounded-3xl bg-white px-5">
      <summary className="min-h-12 cursor-pointer py-3 font-bold marker:text-terracotta">{t.title}</summary>
      <ul className="grid pb-3 sm:grid-cols-2 sm:gap-x-6 lg:grid-cols-3">
        {sorted.slice(0, shown).map((flower) => (
          <li key={flower.number}>
            <Link
              href={`/livada/trag/${flower.number}` as Route}
              prefetch={false}
              className="flex min-h-11 items-center gap-2.5 text-[15px] text-plum no-underline hover:underline"
            >
              <span className="size-3 shrink-0 rounded-full border border-plum/20" style={{ background: PETAL_COLORS[flower.petal] }} aria-hidden="true" />
              <span className="font-bold [overflow-wrap:anywhere]">{flower.name}</span>
              <span className="shrink-0 text-plum-soft">
                {meadow.species[flower.species]} · {fill(t.number, { number: flower.number.toLocaleString("hr-HR") })}
              </span>
            </Link>
          </li>
        ))}
      </ul>
      {sorted.length > shown ? (
        <button
          type="button"
          onClick={() => setShown((current) => current + STEP)}
          className="mb-3 min-h-11 cursor-pointer font-bold text-teal-deep underline underline-offset-4"
        >
          {t.more}
        </button>
      ) : null}
    </details>
  );
}
