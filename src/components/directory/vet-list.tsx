import { VetCard } from "@/components/directory/vet-card";
import type { CountyGroup } from "@/lib/directory";
import { fill } from "@/lib/text";
import { directory as t } from "@/messages/hr/directory";

/** Ustanove po županijama i gradovima, s poveznicama za skok na županiju. */
export function VetList({ groups }: { groups: CountyGroup[] }) {
  return (
    <div className="flex flex-col gap-8">
      <nav aria-label={t.jumpLabel} className="flex flex-wrap gap-2">
        {groups.map((group) => (
          <a
            key={group.countySlug}
            href={`#${group.countySlug}`}
            className="inline-flex min-h-11 items-center rounded-full bg-white px-4 text-[15px] font-semibold text-plum no-underline hover:bg-butter"
          >
            {group.county} <span className="ml-1.5 text-plum-soft">{group.count}</span>
          </a>
        ))}
      </nav>
      {groups.map((group) => (
        <section key={group.countySlug} id={group.countySlug} aria-labelledby={`${group.countySlug}-naslov`} className="flex scroll-mt-6 flex-col gap-4">
          <div className="flex flex-col gap-0.5">
            <h2 id={`${group.countySlug}-naslov`} className="font-display text-3xl font-extrabold">
              {group.county}
            </h2>
            <p className="text-[15px] text-plum-soft">{fill(t.vets.countyCount, { count: group.count })}</p>
          </div>
          {group.cities.map((city) => (
            <div key={city.city} className="flex flex-col gap-3">
              <h3 className="text-xl font-extrabold">{city.city}</h3>
              <ul className="grid gap-3 md:grid-cols-2">
                {city.entries.map((entry) => (
                  <VetCard key={entry.id} entry={entry} />
                ))}
              </ul>
            </div>
          ))}
        </section>
      ))}
    </div>
  );
}
