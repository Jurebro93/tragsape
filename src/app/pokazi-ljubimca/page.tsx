/* eslint-disable @next/next/no-img-element -- slika je već smanjena; `next/image` bi je na našem poslužitelju obrađivao ponovno */
import type { Metadata } from "next";
import Link from "next/link";
import { PageBeacon } from "@/components/page-beacon";
import { PetPhotoForm } from "@/components/pet-photos/photo-form";
import { SiteFooter, SiteHeader } from "@/components/site-chrome";
import { buttonClass } from "@/components/ui/button";
import { petPhotos } from "@/messages/hr/pet-photos";

const t = petPhotos.page;

export const metadata: Metadata = {
  title: t.title,
  description: t.metaDescription,
  alternates: { canonical: "/pokazi-ljubimca" },
};

/** Poziv vlasnicima da pošalju fotografiju ljubimca za objavu. Bez cijena i prodaje. */
export default function PetPhotoPage() {
  return (
    <>
      <SiteHeader tone="butter" />
      <PageBeacon page="/pokazi-ljubimca" />
      <main className="flex-1">
        <div className="md:rounded-b-[40px] md:bg-butter">
          <div className="mx-auto max-w-5xl md:grid md:grid-cols-[1.2fr_1fr] md:items-center md:gap-12 md:px-5 md:pb-14 md:pt-6">
            <div className="flex flex-col items-start gap-4 rounded-b-[40px] bg-butter px-5 pb-8 pt-2 sm:gap-5 md:p-0">
              <h1 className="text-4xl font-extrabold leading-[1.08] sm:text-5xl lg:text-6xl">{t.title}</h1>
              <p className="max-w-lg text-lg leading-snug">{t.lead}</p>
              <a href="#posalji" className={buttonClass("primary", "lg", "w-full sm:w-auto sm:px-10")}>
                {t.action}
              </a>
            </div>
            <div className="flex flex-col gap-3 px-5 pt-6 md:p-0">
              <figure className="mx-auto w-full max-w-md overflow-hidden rounded-[32px] bg-white">
                <img
                  src="/primjeri/pravi/jacky.webp"
                  alt={t.example.alt}
                  width={900}
                  height={900}
                  className="aspect-[4/3] w-full object-cover object-[50%_35%]"
                />
                <figcaption className="flex flex-col px-5 py-4">
                  <span className="font-display text-2xl font-extrabold leading-tight">{t.example.name}</span>
                  <span className="text-[15px] text-plum-soft">{t.example.details}</span>
                  <span className="mt-1.5">{t.example.sentence}</span>
                </figcaption>
              </figure>
              <p className="mx-auto w-full max-w-md px-1 text-[15px] text-plum-soft">{t.forWhom}</p>
            </div>
          </div>
        </div>
        <div className="mx-auto grid max-w-5xl gap-12 px-5 pb-16 pt-10 md:grid-cols-[minmax(0,1fr)_19rem] md:pt-14 lg:grid-cols-[minmax(0,36rem)_minmax(0,1fr)] lg:gap-20">
          <PetPhotoForm />
          <div className="flex flex-col gap-10">
            <section aria-labelledby="nakon-slanja" className="flex flex-col gap-4">
              <h2 id="nakon-slanja" className="text-2xl font-extrabold leading-tight">
                {t.stepsTitle}
              </h2>
              <ol className="flex flex-col gap-4">
                {t.steps.map((step, index) => (
                  <li key={step} className="flex gap-3 leading-snug">
                    <span aria-hidden="true" className="flex size-8 shrink-0 items-center justify-center rounded-full bg-butter font-display font-extrabold">
                      {index + 1}
                    </span>
                    <span className="pt-1">{step}</span>
                  </li>
                ))}
              </ol>
            </section>
            <section aria-labelledby="dobro-je-znati" className="flex flex-col gap-3 rounded-3xl bg-mint p-5">
              <h2 id="dobro-je-znati" className="text-2xl font-extrabold leading-tight">
                {t.safetyTitle}
              </h2>
              {t.safety.map((item) => (
                <p key={item} className="leading-snug">
                  {item}
                </p>
              ))}
              <Link href="/privatnost" className="inline-flex min-h-11 items-center self-start font-bold text-teal-deep underline underline-offset-4">
                {t.privacy}
              </Link>
            </section>
          </div>
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
