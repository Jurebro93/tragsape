"use client";

/* eslint-disable @next/next/no-img-element -- slika živi samo u memoriji preglednika */
import { useEffect, useRef } from "react";
import { shareProps } from "@/components/pet-gallery/gallery-logic";
import { ShareSheet } from "@/components/share-sheet";
import { Button, buttonClass } from "@/components/ui/button";
import { claimHref } from "@/lib/meadow";
import { galleryPhotoPath } from "@/lib/pet-gallery";
import { fill } from "@/lib/text";
import { petPhotos } from "@/messages/hr/pet-photos";

const t = petPhotos.sent;

export type SentPhoto = {
  name: string;
  living: boolean;
  email: string;
  newsletter: boolean;
  url: string;
  /** Broj fotografije na stranici, ili `null` kad prvo čeka pregled. */
  no: number | null;
};

/** Zahvala nakon slanja. Livada se spominje samo uz ljubimca kojeg više nema. */
export function PhotoSent({ photo, onAgain }: { photo: SentPhoto; onAgain: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const visible = photo.no !== null;

  // Obrazac je dulji od zahvale, pa bi posjetitelj inače ostao ispod nje.
  useEffect(() => {
    box.current?.scrollIntoView({ block: "start" });
    heading.current?.focus({ preventScroll: true });
  }, []);

  return (
    <div ref={box} className="flex scroll-mt-6 flex-col gap-6">
      <figure className="flex items-center gap-4 rounded-3xl bg-mint p-4">
        <img src={photo.url} alt="" className="size-24 shrink-0 rounded-2xl bg-white object-cover sm:size-36" />
        <figcaption className="min-w-0 font-display text-2xl font-extrabold leading-tight [overflow-wrap:anywhere] sm:text-3xl">{photo.name}</figcaption>
      </figure>
      <div className="flex flex-col gap-3 text-[17px] leading-relaxed">
        <h2 ref={heading} tabIndex={-1} className="font-display text-3xl font-extrabold leading-tight outline-none sm:text-4xl">
          {visible ? t.title : t.waitingTitle}
        </h2>
        <p>{visible ? (photo.living ? t.living : t.gone) : t.waiting}</p>
        {photo.no !== null ? (
          <div className="flex flex-wrap items-center gap-3 py-1">
            <a href={galleryPhotoPath(photo.no)} className={buttonClass("primary", "md")}>
              {t.open}
            </a>
            <ShareSheet {...shareProps({ no: photo.no, living: photo.living })} variant="secondary" className="min-h-12!" />
          </div>
        ) : null}
        <p className="[overflow-wrap:anywhere]">{fill(t.receipt, { email: photo.email })}</p>
        {photo.newsletter ? <p>{t.newsletter}</p> : null}
      </div>
      {photo.living ? null : (
        <div className="flex flex-col items-start gap-3 rounded-3xl bg-butter p-5">
          <h3 className="font-display text-xl font-extrabold leading-tight">{t.flower.title}</h3>
          <p className="leading-relaxed">{t.flower.body}</p>
          {/* Obična poveznica: ime ljubimca putuje iza znaka #, koji Livada čita pri učitavanju. */}
          <a href={claimHref(photo.name)} className={buttonClass("secondary", "md")}>
            {t.flower.action}
          </a>
        </div>
      )}
      <div className="flex flex-wrap items-center gap-x-6 gap-y-1">
        {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- popis otvoren prije slanja `Link` bi pokazao bez nove fotografije */}
        <a href="/pokazi-ljubimca" className={buttonClass("quiet")}>
          {t.gallery}
        </a>
        <Button variant="quiet" onClick={onAgain}>
          {t.again}
        </Button>
      </div>
    </div>
  );
}
