"use client";

/* eslint-disable @next/next/no-img-element -- slika stiže samo uz ključ iz adrese */
import type { Route } from "next";
import { useActionState, useEffect, useRef } from "react";
import { useFormStatus } from "react-dom";
import type { HideState, PublishState } from "@/app/pokazi-ljubimca/moja/actions";
import { Button, buttonClass, ButtonLink } from "@/components/ui/button";
import { fieldErrorId, invalidProps } from "@/components/ui/field";
import { cn } from "@/lib/cn";
import { keepValues } from "@/lib/keep-values";
import { galleryPhotoPath, type GalleryComment } from "@/lib/pet-gallery";
import { fill } from "@/lib/text";
import { petGallery } from "@/messages/hr/pet-gallery";
import { petPhotos } from "@/messages/hr/pet-photos";
import { dayText } from "./gallery-logic";

const t = petGallery.own;
const CONSENT_ID = "galerija-dopustenje";

type Action<State> = (state: State, formData: FormData) => Promise<State>;

export type OwnPhotoProps = {
  token: string;
  photo: {
    no: number;
    petName: string;
    living: boolean;
    status: "none" | "visible" | "hidden";
    comments: GalleryComment[];
  };
  publish: Action<PublishState>;
  hide: Action<HideState>;
};

function HideButton({ author }: { author: string }) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      aria-label={fill(t.comments.hideLabel, { author })}
      className="min-h-11 cursor-pointer font-bold text-teal-deep underline underline-offset-4 disabled:cursor-default disabled:no-underline"
    >
      {pending ? t.comments.pending : t.comments.hide}
    </button>
  );
}

/** Komentari uz vlastitu fotografiju. Sakriveni nestaje s popisa, pa fokus prelazi na potvrdu iznad njega. */
function OwnComments({ token, comments, hide }: { token: string; comments: GalleryComment[]; hide: OwnPhotoProps["hide"] }) {
  const [state, dispatch] = useActionState<HideState, FormData>(hide, { status: "idle" });
  const outcome = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (state.status !== "idle") outcome.current?.focus();
  }, [state]);
  if (comments.length === 0 && state.status === "idle") return null;

  return (
    <section aria-labelledby="moji-komentari" className="flex flex-col gap-3 pt-3">
      <h2 id="moji-komentari" className="text-2xl font-extrabold leading-tight">
        {t.comments.title}
      </h2>
      <p className="text-plum-soft">{t.comments.body}</p>
      <p
        ref={outcome}
        tabIndex={-1}
        role="status"
        className={state.status === "idle" ? "sr-only" : cn("font-medium outline-none", state.status === "done" ? "text-teal-deep" : "text-danger")}
      >
        {state.status === "idle" ? "" : t.comments[state.status]}
      </p>
      <ul className="flex flex-col gap-3">
        {comments.map((comment) => (
          <li key={comment.id} className="rounded-3xl bg-white px-5 pb-2 pt-4">
            <p className="flex flex-wrap items-baseline gap-x-2.5">
              <strong className="[overflow-wrap:anywhere]">{comment.author}</strong>
              <time dateTime={comment.createdAt} className="text-sm text-plum-soft">
                {dayText(comment.createdAt)}
              </time>
            </p>
            <p className="mt-1 whitespace-pre-line leading-relaxed [overflow-wrap:anywhere]">{comment.text}</p>
            <form action={dispatch}>
              <input type="hidden" name="kljuc" value={token} />
              <input type="hidden" name="komentar" value={comment.id} />
              <HideButton author={comment.author} />
            </form>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Sve što vlasnik fotografije može s poveznice iz e-maila. Povlačenje je na svojoj stranici, s objašnjenjem i potvrdom. */
export function OwnPhotoView({ token, photo, publish, hide }: OwnPhotoProps) {
  const [state, dispatch, pending] = useActionState<PublishState, FormData>(publish, { status: "idle" });
  const outcome = useRef<HTMLParagraphElement>(null);
  const result = state.status === "visible" || state.status === "hidden" ? state.status : null;

  // Obrazac nakon objave nestaje, pa fokus prelazi na ishod.
  useEffect(() => {
    if (result) outcome.current?.focus({ preventScroll: true });
  }, [result]);
  const error =
    pending || result || state.status === "idle"
      ? null
      : state.status === "consent"
        ? t.publish.consent
        : state.status === "invalid"
          ? petPhotos.withdraw.invalid
          : t.publish.failed;
  const query = `?kljuc=${encodeURIComponent(token)}`;
  // Stanje iz odgovora: stranica se osvježi trenutak kasnije.
  const status = photo.status === "none" ? (result ?? "none") : photo.status;

  return (
    <>
      <div className="flex flex-col gap-2">
        <h1 className="text-4xl font-extrabold leading-tight">{t.title}</h1>
        <p className="text-lg leading-relaxed">{t.body}</p>
      </div>
      <figure className="flex flex-col gap-3 self-start">
        <img
          src={`/pokazi-ljubimca/moja/slika${query}`}
          alt={fill(petGallery.photo.alt, { name: photo.petName })}
          className="h-72 w-auto max-w-full rounded-[28px] bg-line object-cover"
        />
        <figcaption className="font-display text-2xl font-extrabold leading-tight [overflow-wrap:anywhere]">{photo.petName}</figcaption>
      </figure>
      <p ref={outcome} tabIndex={-1} role="status" className="rounded-3xl bg-mint px-5 py-4 leading-relaxed outline-none">
        {result === "visible" ? t.publish.done : result === "hidden" ? t.publish.waiting : t.status[status]}
      </p>
      {status === "visible" ? (
        <ButtonLink href={galleryPhotoPath(photo.no) as Route} className="self-start sm:px-10">
          {t.open}
        </ButtonLink>
      ) : null}
      {status === "none" ? (
        <form action={dispatch} onSubmit={keepValues(dispatch)} noValidate className="flex flex-col items-start gap-3 rounded-[28px] bg-white p-5">
          <h2 className="text-2xl font-extrabold leading-tight">{t.publish.title}</h2>
          <input type="hidden" name="kljuc" value={token} />
          <label className="flex min-h-11 cursor-pointer items-start gap-3 py-1.5 text-[15px] leading-snug">
            <input
              id={CONSENT_ID}
              type="checkbox"
              name="consent"
              required
              {...invalidProps(CONSENT_ID, error)}
              className={cn("size-6 shrink-0 cursor-pointer accent-terracotta", error && "outline-2 outline-offset-2 outline-danger")}
            />
            <span>
              {petPhotos.form.consent} <strong className="font-bold">{petPhotos.form.required}</strong>
            </span>
          </label>
          {error ? (
            <p id={fieldErrorId(CONSENT_ID)} role="alert" className="text-[15px] font-medium text-danger">
              {error}
            </p>
          ) : null}
          <Button type="submit" disabled={pending}>
            {pending ? t.publish.pending : t.publish.button}
          </Button>
        </form>
      ) : null}
      <OwnComments token={token} comments={photo.comments} hide={hide} />
      <section aria-labelledby="predomisljanje" className="flex flex-col items-start gap-2 pt-3">
        <h2 id="predomisljanje" className="text-2xl font-extrabold leading-tight">
          {t.withdraw.title}
        </h2>
        <p className="leading-relaxed">{t.withdraw.body}</p>
        {/* Obična poveznica: adresa s ključem ne smije se dohvaćati unaprijed. */}
        <a href={`/pokazi-ljubimca/povuci${query}`} className={buttonClass("secondary", "md", "mt-1")}>
          {t.withdraw.action}
        </a>
      </section>
    </>
  );
}
