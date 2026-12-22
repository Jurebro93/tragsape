import type { Metadata, Route } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { DirectoryHeader, JsonLd } from "@/components/directory/directory-header";
import { CorrectionReport } from "@/components/corrections/correction-report";
import { SourceNote } from "@/components/directory/source-note";
import { VetCard } from "@/components/directory/vet-card";
import { SiteFooter, SiteHeader } from "@/components/site-chrome";
import { directoryEmail, groupOfEntry, mapsUrl, phoneNumbers, VET_ENTRY_PAGES_INDEXED } from "@/lib/directory";
import { fill } from "@/lib/text";
import { directory as t } from "@/messages/hr/directory";
import { CORRECTION_DISCOUNT_PCT } from "@/server/corrections";
import { getVet, listVets, vetSource, vetSourceVersion } from "@/server/directory";
import { env } from "@/server/env";

export function generateStaticParams(): Array<{ id: string }> {
  return listVets().map((vet) => ({ id: vet.id }));
}

export async function generateMetadata({ params }: PageProps<"/imenik/veterinar/[id]">): Promise<Metadata> {
  const { id } = await params;
  const vet = getVet(id);
  if (!vet) {
    return { robots: { index: false, follow: false } };
  }
  return {
    title: `${vet.name}, ${vet.city}`,
    description: `${t.kinds[vet.kind]} u mjestu ${vet.city}: adresa, telefon i karta iz službenog upisnika.`,
    alternates: { canonical: `/imenik/veterinar/${vet.id}` },
    // Dok vlasnik ne odluči drukčije, stranice pojedinih ustanova nisu za tražilice (vidi VET_ENTRY_PAGES_INDEXED).
    robots: VET_ENTRY_PAGES_INDEXED ? undefined : { index: false, follow: true },
  };
}

const link = "font-semibold text-teal underline underline-offset-4 [overflow-wrap:anywhere] hover:text-teal-deep";

export default async function VetPage({ params }: PageProps<"/imenik/veterinar/[id]">) {
  const { id } = await params;
  const vet = getVet(id);
  if (!vet) {
    notFound();
  }
  const group = groupOfEntry(vet);
  const source = vetSource();
  const phones = phoneNumbers(vet.phone);
  const email = directoryEmail(vet.email);
  const nearby = listVets()
    .filter((other) => other.id !== vet.id && other.city === vet.city && Boolean(other.farm) === Boolean(vet.farm))
    .slice(0, 6);
  const address = [vet.street, `${vet.postalCode} ${vet.city}`.trim()].filter(Boolean).join(", ");
  const rows: Array<{ label: string; value: React.ReactNode }> = [
    { label: t.entry.type, value: [vet.farm ? t.farmKind : t.kinds[vet.kind], vet.practiceType].filter(Boolean).join(" · ") },
    {
      label: t.entry.address,
      value: (
        <>
          {address}{" "}
          <a href={mapsUrl(vet)} target="_blank" rel="noopener noreferrer" className={link}>
            {t.entry.map}
          </a>
        </>
      ),
    },
    {
      label: t.entry.phone,
      value:
        phones.length > 0 ? (
          <span className="flex flex-wrap gap-x-4">
            {phones.map((phone) =>
              phone.tel ? (
                <a key={phone.label} href={`tel:${phone.tel}`} className={`${link} inline-flex min-h-11 items-center`}>
                  {phone.label}
                </a>
              ) : (
                <span key={phone.label} className="inline-flex min-h-11 items-center">
                  {phone.label}
                </span>
              ),
            )}
          </span>
        ) : (
          t.entry.noPhone
        ),
    },
    ...(email
      ? [{ label: t.entry.email, value: <a href={`mailto:${email}`} className={link}>{email}</a> }]
      : []),
    ...(vet.website
      ? [
          {
            label: t.entry.website,
            value: (
              <a href={vet.website} target="_blank" rel="noopener noreferrer nofollow" className={link}>
                {vet.website.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "")}
              </a>
            ),
          },
        ]
      : []),
    { label: t.entry.county, value: vet.county },
  ];

  return (
    <>
      <SiteHeader tone="butter" />
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "VeterinaryCare",
          name: vet.name,
          url: `${env.siteUrl}/imenik/veterinar/${vet.id}`,
          telephone: phones.find((phone) => phone.tel)?.tel ?? undefined,
          email: email ?? undefined,
          sameAs: vet.website || undefined,
          address: {
            "@type": "PostalAddress",
            streetAddress: vet.street || undefined,
            postalCode: vet.postalCode || undefined,
            addressLocality: vet.city,
            addressRegion: vet.county,
            addressCountry: "HR",
          },
          geo: vet.lat !== null && vet.lng !== null ? { "@type": "GeoCoordinates", latitude: vet.lat, longitude: vet.lng } : undefined,
        }}
      />
      <DirectoryHeader back={{ href: `/imenik/veterinari/${group}#${vet.countySlug}`, label: t.groups[group].title }} title={vet.name} lead={address} />
      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-8 px-5 pb-16 pt-8">
        <dl className="flex flex-col rounded-3xl bg-white p-5">
          {rows.map((row) => (
            <div key={row.label} className="flex flex-col gap-0.5 border-t border-line py-3 first:border-t-0 first:pt-0 last:pb-0">
              <dt className="text-[13px] font-bold uppercase tracking-[0.06em] text-plum-soft">{row.label}</dt>
              <dd className="leading-relaxed">{row.value}</dd>
            </div>
          ))}
        </dl>
        <CorrectionReport percent={CORRECTION_DISCOUNT_PCT} subject={vet.name} className="-mt-4" />
        <p role="note" className="rounded-3xl bg-butter px-5 py-4 text-[15px] leading-relaxed">
          {vet.farm ? t.entry.farmNote : t.entry.before}
        </p>
        {nearby.length > 0 ? (
          <section aria-labelledby="u-blizini" className="flex flex-col gap-3">
            <h2 id="u-blizini" className="font-display text-2xl font-extrabold">
              {fill(t.entry.nearby, { city: vet.city })}
            </h2>
            <ul className="grid gap-3 md:grid-cols-2">
              {nearby.map((other) => (
                <VetCard key={other.id} entry={other} />
              ))}
            </ul>
          </section>
        ) : null}
        <Link href={`/imenik/veterinari/${group}#${vet.countySlug}` as Route} className="inline-flex min-h-11 items-center font-bold text-teal">
          {fill(t.entry.allIn, { county: vet.county })}
        </Link>
        <SourceNote url={source.url} version={vetSourceVersion([vet.kind])} fetchedOn={source.fetchedOn} subject={vet.name} />
      </main>
      <SiteFooter />
    </>
  );
}
