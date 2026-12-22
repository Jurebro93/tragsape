import type { Metadata } from "next";
import { AttributedLink } from "@/components/attributed-link";
import { CheckIcon } from "@/components/icons";
import { NewsletterForm } from "@/components/newsletter/newsletter-form";
import { PageBeacon } from "@/components/page-beacon";
import { SiteFooter, SiteHeader } from "@/components/site-chrome";
import { Card } from "@/components/ui/card";
import { newsletter } from "@/messages/hr/newsletter";

const t = newsletter.couponPage;

// Stranica za oglase: posjetitelj ostavi e-mail, potvrdi prijavu na newsletter i dobije kod od 30 %
// (issueNewsletterCoupon nakon potvrde). Nije u sitemapu i ne indeksira se.
export const metadata: Metadata = {
  title: t.metaTitle,
  description: t.metaDescription,
  alternates: { canonical: "/popust" },
  robots: { index: false, follow: true },
};

export default function CouponPage() {
  return (
    <>
      <SiteHeader tone="butter" />
      <main className="bg-butter">
        <div className="mx-auto grid max-w-5xl gap-8 px-5 py-10 sm:py-16 md:grid-cols-2 md:items-start">
          <div className="flex flex-col gap-5">
            <p className="text-sm font-bold text-terracotta-deep">{t.eyebrow}</p>
            <h1 className="font-display text-4xl font-extrabold leading-tight sm:text-5xl">{t.title}</h1>
            <p className="text-lg">{t.lead}</p>
            <ul className="flex flex-col gap-3">
              {t.points.map((point) => (
                <li key={point} className="flex gap-3">
                  <span className="mt-0.5 flex h-7 w-7 flex-none items-center justify-center rounded-full bg-teal text-white">
                    <CheckIcon className="h-4 w-4" />
                  </span>
                  <span>{point}</span>
                </li>
              ))}
            </ul>
            <AttributedLink href="/primjer" className="min-h-11 self-start py-2 font-bold text-terracotta-deep underline underline-offset-4">
              {t.example}
            </AttributedLink>
          </div>
          <Card className="flex flex-col gap-4">
            <h2 className="font-display text-2xl font-extrabold">{t.formTitle}</h2>
            <NewsletterForm source="popust" />
          </Card>
        </div>
      </main>
      <SiteFooter />
      <PageBeacon page="/popust" />
    </>
  );
}
