"use client";

import { useSyncExternalStore } from "react";
import { claimHref, memorialStartHref, type MeadowSpecies } from "@/lib/meadow";
import { meadow } from "@/messages/hr/meadow";
import { readMine } from "./mine";

const t = meadow.trail;
const subscribe = () => () => {};

/**
 * Dno stranice cvijeta. Vlasnik cvijeta (prepoznat u ovom pregledniku) dobiva gumb prema besplatnom spomenu
 * s već upisanim imenom; svatko drugi miran, sporedan gumb „Ostavi cvijet”, koji odmah otvara obrazac.
 * Obične poveznice s punim učitavanjem: dio adrese iza znaka # čita se pri učitavanju stranice.
 */
export function TrailActions({
  number,
  name,
  species,
  hasMemorial,
}: {
  number: number;
  name: string;
  species: MeadowSpecies;
  hasMemorial: boolean;
}) {
  const mine = useSyncExternalStore(
    subscribe,
    () => readMine().includes(number),
    () => false,
  );
  if (mine && !hasMemorial) {
    return (
      <div className="flex flex-col items-start gap-3 rounded-3xl bg-butter p-5">
        <p className="text-[17px] leading-relaxed">{t.mineLead}</p>
        <a
          href={memorialStartHref(name, species)}
          className="inline-flex min-h-13 items-center rounded-full bg-terracotta px-6 font-bold text-white no-underline hover:bg-terracotta-deep"
        >
          {t.makeMemorial}
        </a>
      </div>
    );
  }
  if (mine) {
    return null;
  }
  return (
    <div className="flex flex-col items-start gap-3 rounded-3xl bg-white p-5">
      <p className="text-[17px] leading-relaxed">{t.leaveLead}</p>
      <a
        href={claimHref()}
        className="inline-flex min-h-12 items-center rounded-full border-2 border-plum bg-white px-5 font-bold text-plum no-underline hover:bg-butter"
      >
        {t.leave}
      </a>
    </div>
  );
}
