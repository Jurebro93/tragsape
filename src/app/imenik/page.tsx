import type { Metadata } from "next";
import Link from "next/link";
import { DirectoryHeader } from "@/components/directory/directory-header";
import { ArrowRightIcon } from "@/components/icons";
import { SiteFooter, SiteHeader } from "@/components/site-chrome";
import { fill } from "@/lib/text";
import { common } from "@/messages/hr/common";
import { directory as t } from "@/messages/hr/directory";
import { listVets } from "@/server/directory";

export const metadata: Metadata = {
  title: t.hub.title,
  description: t.hub.description,
  alternates: { canonical: "/imenik" },
};

export default function DirectoryHubPage() {
  const count = listVets().length;
  return (
    <>
      <SiteHeader tone="butter" />
      <DirectoryHeader back={{ href: "/", label: common.nav.home }} title={t.hub.title} lead={t.hub.lead} />
      <main className="mx-auto grid w-full max-w-5xl flex-1 gap-4 px-5 pb-16 pt-8 md:grid-cols-2">
        <Link href="/imenik/veterinari" className="flex flex-col gap-2 rounded-3xl bg-white p-6 text-plum no-underline hover:ring-2 hover:ring-teal">
          <span className="font-display text-2xl font-extrabold">{t.hub.vets}</span>
          <span className="leading-relaxed text-plum-soft">{t.hub.vetsLead}</span>
          <span className="mt-auto inline-flex items-center gap-1.5 pt-2 font-bold text-teal">
            {fill(t.vets.countyCount, { count })}
            <ArrowRightIcon size={18} />
          </span>
        </Link>
        <Link href="/imenik/krematoriji" className="flex flex-col gap-2 rounded-3xl bg-white p-6 text-plum no-underline hover:ring-2 hover:ring-teal">
          <span className="font-display text-2xl font-extrabold">{t.hub.crematoria}</span>
          <span className="leading-relaxed text-plum-soft">{t.hub.crematoriaLead}</span>
          <span className="mt-auto inline-flex items-center gap-1.5 pt-2 font-bold text-teal">
            {t.cremation.sections.krematorij}
            <ArrowRightIcon size={18} />
          </span>
        </Link>
      </main>
      <SiteFooter />
    </>
  );
}
