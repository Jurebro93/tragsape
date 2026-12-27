import { AttributedLink } from "@/components/attributed-link";
import { ArrowRightIcon } from "@/components/icons";
import { cn } from "@/lib/cn";
import { petGallery } from "@/messages/hr/pet-gallery";

const t = petGallery.offers;

/**
 * Što Trag šape nudi za ljubimca kojeg više nema: besplatni spomen, kod za popust i Memorijal na poklon (odluka
 * vlasnika 27. 12. 2026.). Stoji ispod galerije i uz fotografiju ljubimca kojeg više nema, nikad uz živog. Bez iznosa,
 * pa ni bazne cijene.
 */
export function MemorialOffers({ stacked = false }: { stacked?: boolean }) {
  return (
    <section aria-labelledby="ponuda-spomena" className="flex flex-col gap-4 rounded-[2rem] bg-mint p-5 sm:p-7">
      <div className="flex flex-col gap-1">
        <h2 id="ponuda-spomena" className="text-2xl font-extrabold leading-tight">
          {t.title}
        </h2>
        <p className="leading-snug">{t.lead}</p>
      </div>
      <ul className={cn("grid gap-3", !stacked && "md:grid-cols-3")}>
        {t.items.map((item) => (
          <li key={item.href} className="flex">
            <AttributedLink href={`${item.href}?iz=galerija`} className="group flex w-full flex-col gap-1.5 rounded-3xl bg-white p-5 text-plum no-underline">
              <span className="font-display text-xl font-extrabold leading-tight">{item.title}</span>
              <span className="leading-snug text-plum-soft">{item.body}</span>
              <span className="mt-auto inline-flex items-center gap-1.5 pt-2 font-bold text-teal-deep underline-offset-4 group-hover:underline">
                {item.action}
                <ArrowRightIcon size={18} />
              </span>
            </AttributedLink>
          </li>
        ))}
      </ul>
    </section>
  );
}
