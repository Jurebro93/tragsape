import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { DirectoryHeader, JsonLd } from "@/components/directory/directory-header";
import { SourceNote } from "@/components/directory/source-note";
import { VetList } from "@/components/directory/vet-list";
import { SiteFooter, SiteHeader } from "@/components/site-chrome";
import { entriesOfGroup, FARM_GROUP, groupByCounty, isVetGroup, VET_GROUP_KINDS, VET_GROUPS, type VetGroup } from "@/lib/directory";
import { common } from "@/messages/hr/common";
import { directory as t } from "@/messages/hr/directory";
import { listVets, vetSource, vetSourceVersion } from "@/server/directory";
import { env } from "@/server/env";

export function generateStaticParams(): Array<{ vrsta: VetGroup }> {
  return VET_GROUPS.map((vrsta) => ({ vrsta }));
}

export async function generateMetadata({ params }: PageProps<"/imenik/veterinari/[vrsta]">): Promise<Metadata> {
  const { vrsta } = await params;
  if (!isVetGroup(vrsta)) {
    return { robots: { index: false, follow: false } };
  }
  const group = t.groups[vrsta];
  return {
    title: group.title,
    description: group.description,
    alternates: { canonical: `/imenik/veterinari/${vrsta}` },
    // Farme i industrija nisu za vlasnike ljubimaca, pa ih ne nudimo tražilicama.
    ...(vrsta === FARM_GROUP ? { robots: { index: false, follow: true } } : {}),
  };
}

/** Sve ustanove jedne vrste na jednoj stranici, po županijama i gradovima. Ova stranica ide u tražilice. */
export default async function VetGroupPage({ params }: PageProps<"/imenik/veterinari/[vrsta]">) {
  const { vrsta } = await params;
  if (!isVetGroup(vrsta)) {
    notFound();
  }
  const group = t.groups[vrsta];
  const entries = entriesOfGroup(listVets(), vrsta);
  const source = vetSource();
  const url = `${env.siteUrl}/imenik/veterinari/${vrsta}`;
  return (
    <>
      <SiteHeader tone="butter" />
      <JsonLd
        data={[
          {
            "@context": "https://schema.org",
            "@type": "CollectionPage",
            name: group.title,
            description: group.description,
            url,
            inLanguage: "hr",
            isBasedOn: source.url,
            numberOfItems: entries.length,
          },
          {
            "@context": "https://schema.org",
            "@type": "BreadcrumbList",
            itemListElement: [
              { "@type": "ListItem", position: 1, name: common.brand, item: env.siteUrl },
              { "@type": "ListItem", position: 2, name: t.title, item: `${env.siteUrl}/imenik` },
              { "@type": "ListItem", position: 3, name: t.vets.title, item: `${env.siteUrl}/imenik/veterinari` },
              { "@type": "ListItem", position: 4, name: group.title, item: url },
            ],
          },
        ]}
      />
      <DirectoryHeader back={{ href: "/imenik/veterinari", label: t.entry.back }} title={group.title} lead={group.lead}>
        <p className="text-[15px] font-semibold text-plum-soft">{t.entry.before}</p>
      </DirectoryHeader>
      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-10 px-5 pb-16 pt-8">
        <VetList groups={groupByCounty(entries)} />
        <SourceNote url={source.url} version={vetSourceVersion(VET_GROUP_KINDS[vrsta])} fetchedOn={source.fetchedOn} />
      </main>
      <SiteFooter />
    </>
  );
}
