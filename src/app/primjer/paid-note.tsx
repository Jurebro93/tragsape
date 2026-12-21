import { AttributedLink } from "@/components/attributed-link";
import { Chip, Eyebrow } from "@/components/ui/card";
import { EXAMPLE_FREE_PARTS, examplePaidParts } from "@/lib/example-memorials";
import { formatEuro } from "@/lib/format";
import type { MemorialView } from "@/lib/memorial";
import { fill } from "@/lib/text";
import { common } from "@/messages/hr/common";
import { marketing } from "@/messages/hr/marketing";
import { getProducts } from "@/server/catalog";

const t = marketing.example;

/**
 * Tiha napomena na vrhu primjera: što se od prikazanog vidi i u besplatnom spomenu, a što je dio
 * Memorijala. Cijena i bazna cijena dolaze iz baze; bez cijene se redak o cijeni ne prikazuje.
 */
export async function ExamplePaidNote({ view }: { view: MemorialView }) {
  const products = await getProducts();
  const memorial = products.memorial ?? null;
  return (
    <aside aria-labelledby="primjer-paketi" className="mx-5 mb-2 flex flex-col gap-3 rounded-3xl bg-white p-4 text-[15px] leading-snug">
      <Eyebrow id="primjer-paketi">{t.title}</Eyebrow>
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
      <p className="text-plum-soft">{t.gestures}</p>
      {memorial ? (
        <p>
          <span className="font-bold">{fill(t.price, { price: formatEuro(memorial.unitAmountCents) })}</span>{" "}
          <span className="text-[13px] text-plum-soft">
            {fill(common.price.base, { amount: formatEuro(memorial.baseAmountCents) })}
          </span>
        </p>
      ) : null}
      <AttributedLink
        href="/cjenik"
        className="inline-flex min-h-11 items-center self-start font-bold text-teal-deep underline underline-offset-4"
      >
        {t.pricingCta}
      </AttributedLink>
    </aside>
  );
}
