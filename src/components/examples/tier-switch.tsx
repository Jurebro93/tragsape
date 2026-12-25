"use client";

import { createContext, use, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { FREE_EXAMPLE_HASH } from "@/components/examples/free-example";
import { cn } from "@/lib/cn";

type Tiers = {
  showPaid: boolean;
  choose: (paid: boolean) => void;
  /** Prekidač je dio stranice koja se zamjenjuje, pa novi primjerak nakon izbora vraća fokus na gumb. */
  switched: boolean;
};

const TierContext = createContext<Tiers | null>(null);

function subscribeHash(callback: () => void): () => void {
  window.addEventListener("hashchange", callback);
  return () => window.removeEventListener("hashchange", callback);
}

/**
 * Primjer istog izmišljenog ljubimca u dva paketa. Stanje živi samo u pregledniku, kao na pregledu
 * u izradi. Iz adrese se čita jedino oznaka `#besplatni` (`FREE_EXAMPLE_HREF`), i to u pregledniku,
 * pa stranica ostaje statična. Prikazuje se uvijek samo jedna inačica, da se oznake sekcija
 * (#pisma, #knjiga) na stranici ne ponavljaju.
 */
export function ExampleTiers({ free, paid }: { free: ReactNode; paid: ReactNode }) {
  const startFree = useSyncExternalStore(
    subscribeHash,
    () => window.location.hash === FREE_EXAMPLE_HASH,
    () => false,
  );
  // Dok posjetitelj sam ne odabere paket, vrijedi oznaka iz adrese.
  const [chosen, setChosen] = useState<boolean | null>(null);
  const showPaid = chosen ?? !startFree;
  const [switched, setSwitched] = useState(false);
  return (
    <TierContext
      value={{
        showPaid,
        choose: (value) => {
          if (value !== showPaid) {
            setSwitched(true);
            setChosen(value);
          }
        },
        switched,
      }}
    >
      {showPaid ? paid : free}
    </TierContext>
  );
}

/** Prekidač „besplatni spomen / Memorijal" s jednim retkom objašnjenja. Stoji iznad portreta. */
export function ExampleTierToggle({
  label,
  freeLabel,
  paidLabel,
  freeNote,
  paidNote,
}: {
  label: string;
  freeLabel: string;
  paidLabel: string;
  freeNote: ReactNode;
  paidNote: ReactNode;
}) {
  const tiers = use(TierContext);
  const active = useRef<HTMLButtonElement>(null);
  const switched = tiers?.switched ?? false;
  useEffect(() => {
    // Prvo učitavanje ne dira fokus; nakon izbora paketa ovaj primjerak je nov i preuzima ga.
    if (switched) {
      active.current?.focus({ preventScroll: true });
    }
  }, [switched]);
  if (!tiers) {
    return null;
  }
  return (
    <div className="mx-5 flex flex-col gap-1.5">
      <div className="flex gap-1 rounded-full bg-white p-1" role="group" aria-label={label}>
        {[
          { text: freeLabel, value: false },
          { text: paidLabel, value: true },
        ].map((tab) => (
          <button
            key={tab.text}
            ref={tiers.showPaid === tab.value ? active : undefined}
            type="button"
            aria-pressed={tiers.showPaid === tab.value}
            onClick={() => tiers.choose(tab.value)}
            className={cn(
              "min-h-11 flex-1 rounded-full px-3 text-[15px] font-bold",
              tiers.showPaid === tab.value ? "bg-plum text-white" : "text-plum hover:bg-butter",
            )}
          >
            {tab.text}
          </button>
        ))}
      </div>
      <p className="px-2 text-center text-[13px] leading-snug text-plum" aria-live="polite">
        {tiers.showPaid ? paidNote : freeNote}
      </p>
    </div>
  );
}
