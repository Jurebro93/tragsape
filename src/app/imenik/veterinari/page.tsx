import type { Metadata, Route } from "next";
import Link from "next/link";
import { DirectoryHeader, JsonLd } from "@/components/directory/directory-header";
import { SourceNote } from "@/components/directory/source-note";
import { VetSearch } from "@/components/directory/vet-search";
import { ArrowRightIcon } from "@/components/icons";
import { SiteFooter, SiteHeader } from "@/components/site-chrome";
import { entriesOfGroup, groupByCounty, groupOfEntry, VET_GROUPS } from "@/lib/directory";
import { fill } from "@/lib/text";
import { common } from "@/messages/hr/common";
import { directory as t } from "@/messages/hr/directory";
import { listVets, vetSource, vetSourceVersion } from "@/server/directory";
import { env } from "@/server/env";

export const metadata: Metadata = {
  title: t.vets.title,
  description: t.vets.description,
  alternates: { canonical: "/imenik/veterinari" },
};

export default function VetsPage() {
  const vets = listVets();
  const source = vetSource();
  const counties = groupByCounty(vets);
  return (
    <>
      <SiteHeader tone="butter" />
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "BreadcrumbList",
          itemListElement: [
            { "@type": "ListItem", position: 1, name: common.brand, item: env.siteUrl },
            { "@type": "ListItem", position: 2, name: t.title, item: `${env.siteUrl}/imenik` },
            { "@type": "ListItem", position: 3, name: t.vets.title, item: `${env.siteUrl}/imenik/veterinari` },
          ],
        }}
      />
      <DirectoryHeader back={{ href: "/imenik", label: t.vets.back }} title={t.vets.title} lead={fill(t.vets.lead, { count: vets.length })} />
      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-10 px-5 pb-16 pt-8">
        <section aria-labelledby="vrste" className="flex flex-col gap-3">
          <h2 id="vrste" className="font-display text-3xl font-extrabold">
            {t.vets.groupsTitle}
          </h2>
          <div className="grid gap-3 sm:grid-cols-2">
            {VET_GROUPS.map((group) => (
              <Link
                key={group}
                href={`/imenik/veterinari/${group}` as Route}
                className="flex flex-col gap-1.5 rounded-3xl bg-white p-5 text-plum no-underline hover:ring-2 hover:ring-teal"
              >
                <span className="font-display text-xl font-extrabold">{t.groups[group].title}</span>
                <span className="text-[15px] leading-relaxed text-plum-soft">{t.groups[group].lead}</span>
                <span className="mt-auto inline-flex items-center gap-1.5 pt-1 font-bold text-teal">
                  {fill(t.vets.countyCount, { count: entriesOfGroup(vets, group).length })}
                  <ArrowRightIcon size={18} />
                </span>
              </Link>
            ))}
          </div>
        </section>

        <VetSearch
          items={vets.map((vet) => ({ id: vet.id, name: vet.name, city: vet.city, county: vet.county, kind: vet.farm ? t.farmKind : t.kinds[vet.kind] }))}
        />

        <section aria-labelledby="zupanije" className="flex flex-col gap-3">
          <h2 id="zupanije" className="font-display text-3xl font-extrabold">
            {t.vets.countiesTitle}
          </h2>
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {counties.map((county) => {
              const entries = county.cities.flatMap((city) => city.entries);
              return (
                <li key={county.countySlug} className="flex flex-col gap-2 rounded-3xl bg-white p-4">
                  <span className="flex items-baseline justify-between gap-2 font-display text-lg font-extrabold">
                    {county.county}
                    <span className="font-sans text-[15px] font-semibold text-plum-soft">{county.count}</span>
                  </span>
                  <span className="flex flex-wrap gap-x-3">
                    {VET_GROUPS.map((group) => {
                      const count = entries.filter((entry) => groupOfEntry(entry) === group).length;
                      return count > 0 ? (
                        <Link
                          key={group}
                          href={`/imenik/veterinari/${group}#${county.countySlug}` as Route}
                          className="inline-flex min-h-11 items-center text-[15px] font-semibold text-teal underline underline-offset-4"
                        >
                          {t.groups[group].short} {count}
                        </Link>
                      ) : null;
                    })}
                  </span>
                </li>
              );
            })}
          </ul>
        </section>

        <section aria-labelledby="hitno" className="flex flex-col gap-2 rounded-3xl bg-white p-5">
          <h2 id="hitno" className="font-display text-2xl font-extrabold">
            {t.vets.emergencyTitle}
          </h2>
          <p className="leading-relaxed">{t.vets.emergencyText}</p>
          <Link href={"/vodic/hitna-veterinarska-pomoc-nocu-i-vikendom-doplate" as Route} className="inline-flex min-h-11 items-center gap-1.5 font-bold text-teal">
            {t.vets.emergencyLink}
            <ArrowRightIcon size={18} />
          </Link>
        </section>

        <SourceNote url={source.url} version={vetSourceVersion()} fetchedOn={source.fetchedOn} />
      </main>
      <SiteFooter />
    </>
  );
}
