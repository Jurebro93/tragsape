"use client";

/* eslint-disable @next/next/no-img-element -- slika živi samo u memoriji preglednika */
import { useEffect, useRef } from "react";
import { Button, buttonClass, ButtonLink } from "@/components/ui/button";
import { claimHref } from "@/lib/meadow";
import { fill } from "@/lib/text";
import { petPhotos } from "@/messages/hr/pet-photos";

const t = petPhotos.sent;

export type SentPhoto = { name: string; living: boolean; email: string; newsletter: boolean; url: string };

/** Zahvala nakon slanja. Livada se spominje samo uz ljubimca kojeg više nema. */
export function PhotoSent({ photo, onAgain }: { photo: SentPhoto; onAgain: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);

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
          {t.title}
        </h2>
        <p>{photo.living ? t.living : t.gone}</p>
        <p className="[overflow-wrap:anywhere]">{fill(t.receipt, { email: photo.email })}</p>
        {photo.newsletter ? <p>{t.newsletter}</p> : null}
      </div>
      {photo.living ? (
        <div className="flex flex-col items-start gap-2">
          <Button variant="secondary" onClick={onAgain}>
            {t.again}
          </Button>
          <ButtonLink href="/vodic" variant="quiet">
            {t.guide}
          </ButtonLink>
        </div>
      ) : (
        <>
          <div className="flex flex-col items-start gap-3 rounded-3xl bg-butter p-5">
            <h3 className="font-display text-xl font-extrabold leading-tight">{t.flower.title}</h3>
            <p className="leading-relaxed">{t.flower.body}</p>
            {/* Obična poveznica: ime ljubimca putuje iza znaka #, koji Livada čita pri učitavanju. */}
            <a href={claimHref(photo.name)} className={buttonClass("secondary", "md")}>
              {t.flower.action}
            </a>
          </div>
          <Button variant="quiet" className="self-start" onClick={onAgain}>
            {t.again}
          </Button>
        </>
      )}
    </div>
  );
}
