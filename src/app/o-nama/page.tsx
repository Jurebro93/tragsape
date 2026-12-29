import type { Metadata, Route } from "next";
import Link from "next/link";
import { SiteFooter, SiteHeader } from "@/components/site-chrome";
import { CONTACT_EMAIL } from "@/lib/contact";
import { about as t } from "@/messages/hr/about";

export const metadata: Metadata = {
  title: t.metaTitle,
  description: t.metaDescription,
  alternates: { canonical: "/o-nama" },
};

const heading = "font-display text-2xl font-extrabold leading-tight sm:text-3xl";
const textLink = "inline-flex min-h-11 items-center font-bold underline underline-offset-4 hover:text-teal-deep";

export default function AboutPage() {
  return (
    <>
      <SiteHeader tone="butter" />
      <main>
        <div className="bg-butter">
          <div className="mx-auto flex w-full max-w-3xl flex-col gap-3 px-5 pb-10 pt-6 sm:pb-12 sm:pt-10">
            <h1 className="font-display text-4xl font-extrabold leading-tight sm:text-5xl">{t.title}</h1>
            <p className="text-lg">{t.lead}</p>
          </div>
        </div>
        <div className="mx-auto flex w-full max-w-3xl flex-col gap-10 px-5 pb-16 pt-10">
          <section className="flex flex-col gap-3">
            <h2 className={heading}>{t.doTitle}</h2>
            <ul className="flex flex-col gap-1">
              {t.actions.map((action) => (
                <li key={action.href}>
                  <Link href={action.href as Route} className={textLink}>
                    {action.label}
                  </Link>
                </li>
              ))}
            </ul>
          </section>
          {t.sections.map((section) => (
            <section key={section.id} id={section.id} className="flex scroll-mt-24 flex-col gap-3">
              <h2 className={heading}>{section.title}</h2>
              {section.text.map((text) => (
                <p key={text}>{text}</p>
              ))}
              {section.id === "pogreska" ? (
                <a href={`mailto:${CONTACT_EMAIL}`} className={`${textLink} self-start`}>
                  {CONTACT_EMAIL}
                </a>
              ) : null}
            </section>
          ))}
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
