/* eslint-disable @next/next/no-img-element -- slike su već smanjene; `next/image` bi ih na našem poslužitelju obrađivao ponovno */
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { BackLink } from "@/components/pet-gallery/back-link";
import { Comments } from "@/components/pet-gallery/comments";
import { dayText, photoRatio, photoSrcSet, shareProps, variantSize } from "@/components/pet-gallery/gallery-logic";
import { MemorialOffers } from "@/components/pet-gallery/memorial-offers";
import { PetDetails } from "@/components/pet-gallery/photo-card";
import { Reactions } from "@/components/pet-gallery/reactions";
import { ReportButton } from "@/components/pet-gallery/report-dialog";
import { ShareSheet } from "@/components/share-sheet";
import { SiteFooter, SiteHeader } from "@/components/site-chrome";
import { buttonClass, ButtonLink } from "@/components/ui/button";
import { claimHref } from "@/lib/meadow";
import { galleryImageSrc, galleryPhotoPath, parseGalleryNo, type GalleryPhoto } from "@/lib/pet-gallery";
import { fill } from "@/lib/text";
import { petGallery } from "@/messages/hr/pet-gallery";
import { petPhotos } from "@/messages/hr/pet-photos";
import { getGalleryPhoto, listGalleryComments } from "@/server/pet-gallery";

const t = petGallery.photo;
const flower = petPhotos.sent.flower;

async function findPhoto(params: PageProps<"/pokazi-ljubimca/[broj]">["params"]): Promise<GalleryPhoto | null> {
  const no = parseGalleryNo((await params).broj);
  return no === null ? null : getGalleryPhoto(no);
}

/** Stranica se dijeli poveznicom, ali se ne indeksira. Slika uz poveznicu je sama fotografija. */
export async function generateMetadata({ params }: PageProps<"/pokazi-ljubimca/[broj]">): Promise<Metadata> {
  const robots = { index: false, follow: true };
  const photo = await findPhoto(params);
  if (!photo) {
    return { title: petPhotos.page.title, robots };
  }
  // Srednja inačica: neke aplikacije za poruke sliku veću od nekoliko stotina kilobajta ne prikažu.
  const image = { url: galleryImageSrc(photo.no, "medium"), ...variantSize(photo, "medium"), alt: fill(t.alt, { name: photo.petName }) };
  return {
    title: photo.petName,
    description: fill(t.metaDescription, { name: photo.petName }),
    robots,
    openGraph: { title: photo.petName, description: photo.sentence, type: "article", url: galleryPhotoPath(photo.no), images: [image] },
    twitter: { card: "summary_large_image", title: photo.petName, description: photo.sentence, images: [image] },
  };
}

/** Poziv na kraju: objava vlastitog ljubimca, a uz ljubimca kojeg više nema miran poziv na Livadu sjećanja. */
function NextStep({ photo }: { photo: GalleryPhoto }) {
  return (
    <section aria-labelledby="dalje" className="flex flex-col items-start gap-3 rounded-[28px] bg-butter p-6">
      <h2 id="dalje" className="text-2xl font-extrabold leading-tight">
        {photo.living ? t.invite.title : flower.title}
      </h2>
      <p className="leading-relaxed">{photo.living ? t.invite.body : flower.body}</p>
      {photo.living ? (
        <ButtonLink href="/pokazi-ljubimca/objavi" size="md">
          {t.invite.action}
        </ButtonLink>
      ) : (
        // Obična poveznica: ime ljubimca putuje iza znaka #, koji Livada čita pri učitavanju.
        <a href={claimHref(photo.petName)} className={buttonClass("secondary", "md")}>
          {flower.action}
        </a>
      )}
    </section>
  );
}

async function Content({ params }: Pick<PageProps<"/pokazi-ljubimca/[broj]">, "params">) {
  const photo = await findPhoto(params);
  if (!photo) {
    notFound();
  }
  const comments = await listGalleryComments(photo.no);
  const ratio = photoRatio(photo);
  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] lg:gap-12">
      <div className="lg:sticky lg:top-6 lg:self-start">
        {/* Širina prati omjer, pa se cijela fotografija vidi bez pomicanja, a mjesto za nju postoji i prije učitavanja. */}
        <img
          src={galleryImageSrc(photo.no, "medium")}
          srcSet={photoSrcSet(photo, ["medium", "full"])}
          sizes="(min-width: 1024px) 490px, (min-width: 768px) 728px, calc(100vw - 40px)"
          alt={fill(t.alt, { name: photo.petName })}
          width={photo.width}
          height={photo.height}
          fetchPriority="high"
          style={{ aspectRatio: ratio, width: `min(100%, calc(82svh * ${ratio.toFixed(4)}))` }}
          className="h-auto rounded-[28px] bg-line object-cover"
        />
      </div>
      <div className="flex min-w-0 flex-col gap-10">
        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <h1 className="text-4xl font-extrabold leading-[1.08] [overflow-wrap:anywhere] sm:text-5xl">{photo.petName}</h1>
            <PetDetails photo={photo} />
          </div>
          <p className="text-xl leading-snug [overflow-wrap:anywhere]">{photo.sentence}</p>
          <p className="flex flex-wrap gap-x-2 text-[15px] text-plum-soft">
            <strong className="text-plum">{t.thanks}</strong>
            <span>{fill(t.since, { date: dayText(photo.publishedAt) })}</span>
          </p>
          <Reactions photo={photo} labels />
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
            <ShareSheet {...shareProps(photo)} variant="secondary" />
            <ReportButton no={photo.no} />
          </div>
        </div>
        <Comments no={photo.no} initial={comments} />
        <NextStep photo={photo} />
        {photo.living ? null : <MemorialOffers stacked />}
      </div>
    </div>
  );
}

export default function GalleryPhotoPage(props: PageProps<"/pokazi-ljubimca/[broj]">) {
  return (
    <>
      <SiteHeader />
      <main className="mx-auto w-full max-w-3xl flex-1 px-5 pb-16 lg:max-w-5xl">
        <div className="mb-2">
          <BackLink />
        </div>
        <Suspense fallback={<div className="aspect-[4/5] max-h-[82svh] w-full rounded-[28px] bg-line lg:w-1/2" />}>
          <Content params={props.params} />
        </Suspense>
      </main>
      <SiteFooter />
    </>
  );
}
