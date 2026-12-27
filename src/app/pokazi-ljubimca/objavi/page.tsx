import type { Metadata } from "next";
import Link from "next/link";
import { PageBeacon } from "@/components/page-beacon";
import { BackLink } from "@/components/pet-gallery/back-link";
import { PetPhotoForm } from "@/components/pet-photos/photo-form";
import { SiteFooter, SiteHeader } from "@/components/site-chrome";
import { petPhotos } from "@/messages/hr/pet-photos";

const t = petPhotos.publish;

export const metadata: Metadata = {
  title: t.title,
  description: t.metaDescription,
  alternates: { canonical: "/pokazi-ljubimca/objavi" },
};

/** Obrazac kojim svatko objavi svog ljubimca. Fotografija je u galeriji odmah nakon slanja. */
export default function PublishPetPage() {
  return (
    <>
      <SiteHeader tone="butter" />
      <PageBeacon page="/pokazi-ljubimca/objavi" />
      <main className="flex-1">
        <div className="rounded-b-[40px] bg-butter">
          <div className="mx-auto flex max-w-5xl flex-col items-start gap-2 px-5 pb-8 md:pb-10">
            <BackLink />
            <h1 className="text-4xl font-extrabold leading-[1.08] sm:text-5xl">{t.title}</h1>
            <p className="max-w-lg text-lg leading-snug">{t.lead}</p>
          </div>
        </div>
        <div className="mx-auto grid max-w-5xl gap-12 px-5 pb-16 pt-8 md:grid-cols-[minmax(0,1fr)_19rem] md:pt-12 lg:grid-cols-[minmax(0,36rem)_minmax(0,1fr)] lg:gap-20">
          <PetPhotoForm />
          <section aria-labelledby="dobro-je-znati" className="flex flex-col gap-3 self-start rounded-[28px] bg-mint p-6">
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
      </main>
      <SiteFooter />
    </>
  );
}
