import type { Metadata } from "next";
import { AttributedLink } from "@/components/attributed-link";
import { PageBeacon } from "@/components/page-beacon";
import { GalleryGrid } from "@/components/pet-gallery/gallery-grid";
import { MemorialOffers } from "@/components/pet-gallery/memorial-offers";
import { OldFormLink } from "@/components/pet-gallery/old-form-link";
import { SiteFooter, SiteHeader } from "@/components/site-chrome";
import { buttonClass } from "@/components/ui/button";
import { petGallery } from "@/messages/hr/pet-gallery";
import { petPhotos } from "@/messages/hr/pet-photos";
import { listGallery } from "@/server/pet-gallery";

const t = petPhotos.page;

export const metadata: Metadata = {
  title: t.title,
  description: t.metaDescription,
  alternates: { canonical: "/pokazi-ljubimca" },
};

/** Galerija ljubimaca koje su objavili posjetitelji; ispod nje ponuda za one kojih više nema, bez cijena. */
export default async function PetGalleryPage() {
  const photos = await listGallery(null);
  return (
    <>
      <SiteHeader tone="butter" />
      <PageBeacon page="/pokazi-ljubimca" />
      <OldFormLink />
      <main className="flex-1">
        <div className="rounded-b-[40px] bg-butter">
          <div className="mx-auto flex max-w-3xl flex-col items-start gap-4 px-5 pb-8 pt-2 md:pb-10 md:pt-6 lg:max-w-5xl lg:flex-row lg:items-end lg:justify-between lg:gap-12">
            <div className="flex flex-col gap-3">
              <h1 className="text-4xl font-extrabold leading-[1.08] sm:text-5xl lg:text-6xl">{t.title}</h1>
              <p className="max-w-lg text-lg leading-snug">{t.lead}</p>
            </div>
            {/* Staro sidro #posalji: bez skripti vodi do gumba, a sa skriptama na sam obrazac (`OldFormLink`). */}
            <div id="posalji" className="w-full shrink-0 scroll-mt-6 sm:w-auto">
              <AttributedLink href="/pokazi-ljubimca/objavi" className={buttonClass("primary", "lg", "w-full sm:px-10")}>
                {t.action}
              </AttributedLink>
            </div>
          </div>
        </div>
        <div className="mx-auto flex max-w-3xl flex-col gap-6 px-5 pb-16 pt-8 lg:max-w-5xl">
          <h2 className="text-2xl font-extrabold leading-tight">{petGallery.list.thanks}</h2>
          <GalleryGrid initial={photos} />
          <div className="pt-6">
            <MemorialOffers />
          </div>
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
