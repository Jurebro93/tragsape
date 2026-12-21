import type { Metadata, Route } from "next";
import { CONTACT_EMAIL } from "@/lib/contact";
import Link from "next/link";
import { CorrectionReport } from "@/components/corrections/correction-report";
import { DirectoryHeader, JsonLd } from "@/components/directory/directory-header";
import { ArrowRightIcon } from "@/components/icons";
import { SiteFooter, SiteHeader } from "@/components/site-chrome";
import { ButtonLink } from "@/components/ui/button";
import { CREMATION_KINDS, type CremationEntry } from "@/lib/directory";
import { formatPetDate } from "@/lib/format";
import { fill } from "@/lib/text";
import { common } from "@/messages/hr/common";
import { directory } from "@/messages/hr/directory";
import { CORRECTION_DISCOUNT_PCT } from "@/server/corrections";
import { listCremation } from "@/server/directory";
import { env } from "@/server/env";

const t = directory.cremation;
const link = "font-semibold text-teal underline underline-offset-4 [overflow-wrap:anywhere] hover:text-teal-deep";
const MAP = "https://www.google.com/maps/search/?api=1&query=";

export const metadata: Metadata = {
  title: t.title,
  description: t.description,
  alternates: { canonical: "/imenik/krematoriji" },
};

function telOf(phone: string): string {
  const digits = phone.replace(/[^\d+]/g, "");
  return digits.startsWith("+") ? digits : digits.startsWith("0") ? `+385${digits.slice(1)}` : digits;
}

function CremationCard({ entry }: { entry: CremationEntry }) {
  const address = [entry.address, [entry.postal_code, entry.city].filter(Boolean).join(" ")].filter(Boolean).join(", ");
  return (
    <li className="flex flex-col gap-3 rounded-3xl bg-white p-5">
      <div className="flex flex-col gap-1">
        <h3 className="font-display text-xl font-extrabold leading-snug">{entry.name}</h3>
        <p className="text-[15px] text-plum-soft">
          {address}{" "}
          <a href={`${MAP}${encodeURIComponent(`${entry.name.split("(")[0]} ${address}`)}`} target="_blank" rel="noopener noreferrer" className={link}>
            {directory.entry.map}
          </a>
        </p>
      </div>
      <div className="flex flex-wrap gap-x-4 text-[15px]">
        {entry.phone ? (
          <a href={`tel:${telOf(entry.phone)}`} className={`${link} inline-flex min-h-11 items-center`}>
            {entry.phone}
          </a>
        ) : null}
        {entry.email ? (
          <a href={`mailto:${entry.email}`} className={`${link} inline-flex min-h-11 items-center`}>
            {entry.email}
          </a>
        ) : null}
        {entry.website ? (
          <a href={entry.website} target="_blank" rel="noopener noreferrer" className={`${link} inline-flex min-h-11 items-center`}>
            {entry.website.replace(/^https?:\/\/(www\.)?/, "").split("/")[0]}
          </a>
        ) : null}
      </div>
      {entry.pickup ? (
        <p className="leading-relaxed">
          <strong>{t.pickup}:</strong> {entry.pickup}
        </p>
      ) : null}
      {entry.services ? (
        <p className="leading-relaxed">
          <strong>{t.services}:</strong> {entry.services}
        </p>
      ) : null}
      {entry.prices && entry.prices.length > 0 ? (
        <div className="flex flex-col gap-1.5 rounded-2xl bg-vanilla px-4 py-3">
          <strong className="text-[15px]">{t.prices}</strong>
          <ul className="flex list-disc flex-col gap-1 pl-5 text-[15px] leading-relaxed">
            {entry.prices.map((price) => (
              <li key={price}>{price}</li>
            ))}
          </ul>
          {entry.price_url ? (
            <a href={entry.price_url} target="_blank" rel="noopener noreferrer" className={`${link} inline-flex min-h-11 items-center self-start text-[15px]`}>
              {t.priceLink}
            </a>
          ) : null}
        </div>
      ) : null}
      <details className="text-[14px] text-plum-soft">
        <summary className="flex min-h-11 cursor-pointer items-center font-semibold">{t.sources}</summary>
        <ol className="flex list-decimal flex-col gap-1.5 pb-1 pl-5">
          {entry.sources.map((source) => (
            <li key={source.url + source.claim}>
              <a href={source.url} target="_blank" rel="noopener noreferrer" className={link}>
                {source.title}
              </a>{" "}
              ({fill(t.accessed, { date: formatPetDate(source.accessed_on) ?? source.accessed_on })})
            </li>
          ))}
        </ol>
      </details>
    </li>
  );
}

export default function CremationPage() {
  const entries = listCremation();
  const checkedOn = entries.flatMap((entry) => entry.sources.map((source) => source.accessed_on)).sort().at(-1) ?? "";
  const url = `${env.siteUrl}/imenik/krematoriji`;
  return (
    <>
      <SiteHeader tone="butter" />
      <JsonLd
        data={[
          {
            "@context": "https://schema.org",
            "@type": "CollectionPage",
            name: t.title,
            description: t.description,
            url,
            inLanguage: "hr",
            hasPart: {
              "@type": "ItemList",
              itemListElement: entries.map((entry, index) => ({
                "@type": "ListItem",
                position: index + 1,
                item: {
                  "@type": "LocalBusiness",
                  name: entry.name,
                  telephone: entry.phone ?? undefined,
                  url: entry.website ?? undefined,
                  address: { "@type": "PostalAddress", streetAddress: entry.address ?? undefined, addressLocality: entry.city, addressCountry: "HR" },
                },
              })),
            },
          },
          {
            "@context": "https://schema.org",
            "@type": "BreadcrumbList",
            itemListElement: [
              { "@type": "ListItem", position: 1, name: common.brand, item: env.siteUrl },
              { "@type": "ListItem", position: 2, name: directory.title, item: `${env.siteUrl}/imenik` },
              { "@type": "ListItem", position: 3, name: t.title, item: url },
            ],
          },
        ]}
      />
      <DirectoryHeader back={{ href: "/imenik", label: directory.title }} title={t.title} lead={t.lead} />
      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-10 px-5 pb-16 pt-8">
        <section aria-labelledby="daleko" className="flex flex-col gap-2 rounded-3xl bg-mint px-5 py-4">
          <h2 id="daleko" className="font-display text-xl font-extrabold">
            {t.farTitle}
          </h2>
          <p className="leading-relaxed">{t.farText}</p>
        </section>
        {CREMATION_KINDS.map((kind) => {
          const list = entries.filter((entry) => entry.kind === kind);
          return list.length > 0 ? (
            <section key={kind} aria-labelledby={`vrsta-${kind}`} className="flex flex-col gap-4">
              <h2 id={`vrsta-${kind}`} className="font-display text-3xl font-extrabold">
                {t.sections[kind]}
              </h2>
              <ul className="grid gap-4 lg:grid-cols-2">
                {list.map((entry) => (
                  <CremationCard key={entry.name} entry={entry} />
                ))}
              </ul>
            </section>
          ) : null;
        })}
        <section
          aria-labelledby="livada-redak"
          className="flex flex-col items-start gap-3 rounded-3xl bg-mint px-5 py-4 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex flex-col gap-1">
            <h2 id="livada-redak" className="font-display text-xl font-extrabold">
              {t.meadow.title}
            </h2>
            <p className="leading-relaxed">{t.meadow.text}</p>
          </div>
          <ButtonLink href="/livada" variant="secondary" size="md" className="shrink-0">
            {t.meadow.cta}
          </ButtonLink>
        </section>
        <section aria-labelledby="vodici" className="flex flex-col gap-3 rounded-3xl bg-white p-5">
          <h2 id="vodici" className="font-display text-2xl font-extrabold">
            {t.guides}
          </h2>
          <ul className="flex flex-col">
            {t.guideLinks.map((guide) => (
              <li key={guide.slug} className="border-t border-line first:border-t-0">
                <Link href={`/vodic/${guide.slug}` as Route} className="flex min-h-12 items-center justify-between gap-3 py-2 font-semibold text-plum no-underline hover:underline">
                  {guide.title}
                  <ArrowRightIcon size={18} className="shrink-0 text-terracotta" />
                </Link>
              </li>
            ))}
          </ul>
        </section>
        <p className="rounded-3xl bg-butter px-5 py-4 text-[15px] leading-relaxed">
          {fill(t.checked, { date: formatPetDate(checkedOn) ?? checkedOn })} {directory.source.fix}{" "}
          <a href={`mailto:${CONTACT_EMAIL}`} className="font-semibold text-teal-deep underline underline-offset-4">
            {CONTACT_EMAIL}
          </a>
        </p>
        <CorrectionReport percent={CORRECTION_DISCOUNT_PCT} subject={t.title} />
      </main>
      <SiteFooter />
    </>
  );
}
