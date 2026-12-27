"use client";

/* eslint-disable @next/next/no-img-element -- slike su već smanjene; `next/image` bi ih na našem poslužitelju obrađivao ponovno */
import type { Route } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { CommentIcon } from "@/components/icons";
import { ShareSheet } from "@/components/share-sheet";
import { galleryImageSrc, galleryPhotoPath, type GalleryPhoto } from "@/lib/pet-gallery";
import { fill, plural } from "@/lib/text";
import { petGallery } from "@/messages/hr/pet-gallery";
import { cardRatio, photoSrcSet, shareProps } from "./gallery-logic";
import { useLive } from "./photo-store";
import { Reactions } from "./reactions";

const t = petGallery.photo;

export const CARD = "relative overflow-hidden rounded-[28px] bg-white";
const IMAGE_SIZES = "(min-width: 1024px) 312px, (min-width: 768px) 352px, calc(100vw - 40px)";

/** Oznaka uz ime: „U sjećanju” ili „Prvi na stranici”. */
export function Tag({ children }: { children: ReactNode }) {
  return <span className="inline-flex items-center rounded-full bg-mint px-2.5 py-0.5 text-[13px] font-bold text-teal-deep">{children}</span>;
}

/** Vrsta ljubimca i, kad ga više nema, mirna oznaka uz nju. */
export function PetDetails({ photo }: { photo: Pick<GalleryPhoto, "species" | "living"> }) {
  return (
    <p className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[15px] text-plum-soft">
      {petGallery.species[photo.species]}
      {photo.living ? null : <Tag>{t.gone}</Tag>}
    </p>
  );
}

/** Fotografija u galeriji. Dodir na sliku, ime ili rečenicu otvara njezinu stranicu; reakcije rade na mjestu. */
export function PhotoCard({ photo, eager = false }: { photo: GalleryPhoto; eager?: boolean }) {
  const { comments } = useLive(photo);
  const path = galleryPhotoPath(photo.no);
  return (
    <article className={CARD}>
      <div className="relative">
        <img
          src={galleryImageSrc(photo.no, "medium")}
          srcSet={photoSrcSet(photo, ["thumb", "medium"])}
          sizes={IMAGE_SIZES}
          alt={fill(t.alt, { name: photo.petName })}
          width={photo.width}
          height={photo.height}
          loading={eager ? "eager" : "lazy"}
          fetchPriority={eager ? "high" : undefined}
          decoding="async"
          style={{ aspectRatio: cardRatio(photo) }}
          className="w-full bg-line object-cover"
        />
        <div className="flex flex-col gap-1 px-5 pb-1.5 pt-4">
          <h3 className="text-2xl font-extrabold leading-tight [overflow-wrap:anywhere]">
            <Link
              href={path as Route}
              data-foto={photo.no}
              className="text-plum no-underline after:absolute after:inset-0 after:rounded-t-[28px] focus-visible:outline-none focus-visible:after:outline-3 focus-visible:after:-outline-offset-3 focus-visible:after:outline-teal"
            >
              {photo.petName}
            </Link>
          </h3>
          <PetDetails photo={photo} />
          <p className="mt-1 leading-snug [overflow-wrap:anywhere]">{photo.sentence}</p>
        </div>
      </div>
      <div className="px-5 pb-2 pt-1.5">
        <Reactions photo={photo} />
        <div className="mt-3 flex items-center justify-between gap-1 border-t-2 border-line pt-1">
          <Link
            href={`${path}#komentari` as Route}
            className="-ml-2 inline-flex min-h-11 items-center gap-2 rounded-full px-2 text-[15px] font-bold text-plum no-underline hover:bg-vanilla"
          >
            <CommentIcon />
            {comments > 0 ? plural(comments, t.comments) : t.comment}
          </Link>
          <ShareSheet {...shareProps(photo)} className="-mr-2 px-2!" />
        </div>
      </div>
    </article>
  );
}
