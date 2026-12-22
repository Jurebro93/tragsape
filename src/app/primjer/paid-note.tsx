import { AttributedLink } from "@/components/attributed-link";
import { ExampleTierToggle } from "@/components/examples/tier-switch";
import { Chip, Eyebrow } from "@/components/ui/card";
import { EXAMPLE_FREE_PARTS, examplePaidParts } from "@/lib/example-memorials";
import { formatEuro } from "@/lib/format";
import type { MemorialView } from "@/lib/memorial";
import { fill } from "@/lib/text";
import { common } from "@/messages/hr/common";
import { marketing } from "@/messages/hr/marketing";
import { getProducts } from "@/server/catalog";

const t = marketing.example;

/** Cijena Memorijala s baznom cijenom, obje iz baze. Bez proizvoda u cjeniku ne ispisuje ništa. */
async function MemorialPrice({ block = false }: { block?: boolean }) {
  const memorial = (await getProducts()).memorial ?? null;
  if (!memorial) {
    return null;
  }
  const price = (
    <>
      <span className="font-bold">{fill(t.price, { price: formatEuro(memorial.unitAmountCents) })}</span>{" "}
      <span className="text-[13px] text-plum-soft">
        {fill(common.price.base, { amount: formatEuro(memorial.baseAmountCents) })}
      </span>
    </>
  );
  // Kao zaseban odlomak samo kad cijene ima, da bez proizvoda u cjeniku ne ostane prazan redak.
  return block ? <p>{price}</p> : price;
}

/**
 * Vrh primjera: samo prekidač paketa i jedan redak. Namjerno kratko, da se na mobitelu oznaka
 * „primjer", fotografija i ime vide bez pomicanja; popis po paketima stoji na dnu stranice.
 */
export function ExampleSwitchNote() {
  return (
    <ExampleTierToggle
      label={t.switch.label}
      freeLabel={t.switch.free}
      paidLabel={t.switch.paid}
      freeNote={t.switch.freeNote}
      paidNote={
        <>
          {t.switch.paidNote} <MemorialPrice />
        </>
      }
    />
  );
}

/**
 * Kartica na dnu primjera: što se od prikazanog vidi i u besplatnom spomenu, a što je dio
 * Memorijala. Popis plaćenih dijelova izvodi se iz onoga što primjer stvarno prikazuje.
 */
export function ExamplePackagesNote({ view, free = false }: { view: MemorialView; free?: boolean }) {
  return (
    <aside aria-labelledby="primjer-paketi" className="flex flex-col gap-3 rounded-3xl bg-white p-5 text-[15px] leading-snug">
      <Eyebrow id="primjer-paketi">{free ? t.titleFree : t.title}</Eyebrow>
      <div className="flex flex-col gap-1.5">
        <p className="font-bold">{t.freeLabel}</p>
        <ul className="flex flex-wrap gap-1.5">
          {EXAMPLE_FREE_PARTS.map((part) => (
            <li key={part}>
              <Chip tone="butter" className="px-3 py-1 text-sm">
                {t.free[part]}
              </Chip>
            </li>
          ))}
        </ul>
      </div>
      <div className="flex flex-col gap-1.5">
        <p className="font-bold">{t.paidLabel}</p>
        <ul className="flex flex-wrap gap-1.5">
          {examplePaidParts(view).map((part) => (
            <li key={part}>
              <Chip tone="mint" className="px-3 py-1 text-sm">
                {t.paid[part]}
              </Chip>
            </li>
          ))}
        </ul>
      </div>
      <p className="text-plum-soft">{t.notShown}</p>
      <p className="text-plum-soft">{t.gestures}</p>
      <MemorialPrice block />
      <AttributedLink
        href="/cjenik"
        className="inline-flex min-h-11 items-center self-start font-bold text-teal-deep underline underline-offset-4"
      >
        {t.pricingCta}
      </AttributedLink>
    </aside>
  );
}
