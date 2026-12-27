"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Field, fieldErrorId, Input, invalidProps, Textarea } from "@/components/ui/field";
import { MAX_COMMENT_AUTHOR_LENGTH, type GalleryComment } from "@/lib/pet-gallery";
import { useHydrated } from "@/lib/use-hydrated";
import { petGallery } from "@/messages/hr/pet-gallery";
import { commentErrors, dayText, readCommentAnswer, type CommentErrors, type CommentFailure } from "./gallery-logic";
import { setLive } from "./photo-store";
import { postJson } from "./post-json";
import { ReportButton } from "./report-dialog";

const t = petGallery.comments;

const FIELD = { author: "komentar-ime", text: "komentar-tekst" } as const;

function CommentForm({ no, onAdded }: { no: number; onAdded: (comment: GalleryComment) => void }) {
  const [errors, setErrors] = useState<CommentErrors>({});
  const [failure, setFailure] = useState<CommentFailure | null>(null);
  const [state, setState] = useState<"idle" | "busy" | "done">("idle");
  const hydrated = useHydrated();
  const sending = useRef(false);

  /** Upisano uvijek ostaje u poljima; fokus ide na prvo koje treba ispraviti. */
  function show(found: CommentErrors): boolean {
    setErrors(found);
    const first = found.author ? "author" : found.text ? "text" : null;
    if (first) document.getElementById(FIELD[first])?.focus();
    return first !== null;
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (sending.current) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    setFailure(null);
    setState("idle");
    if (show(commentErrors(data.get("author"), data.get("text")))) return;
    sending.current = true;
    setState("busy");
    const answer = readCommentAnswer(
      await postJson("/api/pokazi-ljubimca/komentar", {
        no,
        author: data.get("author"),
        text: data.get("text"),
        website: data.get("website"),
        // Od otvaranja stranice, a ne od oživljavanja: komentar napisan na sporoj mreži inače bi izgledao kao robot.
        elapsedMs: Math.round(performance.now()),
      }),
    );
    sending.current = false;
    if ("comment" in answer) {
      const text = form.elements.namedItem("text");
      if (text instanceof HTMLTextAreaElement) text.value = "";
      setState("done");
      onAdded(answer.comment);
      return;
    }
    setState("idle");
    if (answer.error === "author") show({ author: "author" });
    else if (answer.error === "empty" || answer.error === "long" || answer.error === "blocked") show({ text: answer.error });
    else setFailure(answer.error);
  }

  const error = (field: keyof CommentErrors) => (errors[field] ? t.errors[errors[field]] : null);
  return (
    <form
      noValidate
      onSubmit={submit}
      onChange={(event) => {
        const name = (event.target as unknown as HTMLInputElement).name;
        if (name === "author" || name === "text") setErrors((current) => ({ ...current, [name]: undefined }));
      }}
      // Obavijest o kolačićima stoji pri dnu zaslona; polje se zato pomakne iznad nje (scroll-padding na stranici).
      onFocus={(event) => {
        if (event.target.matches("input, textarea")) event.target.scrollIntoView({ block: "nearest" });
      }}
      className="flex flex-col gap-4 rounded-[28px] bg-white p-5"
    >
      <h3 className="text-xl font-extrabold leading-tight">{t.form.title}</h3>
      <Field label={t.form.name} htmlFor={FIELD.author} error={error("author")}>
        <Input
          id={FIELD.author}
          name="author"
          required
          maxLength={MAX_COMMENT_AUTHOR_LENGTH}
          autoComplete="given-name"
          {...invalidProps(FIELD.author, error("author"))}
        />
      </Field>
      <Field label={t.form.text} htmlFor={FIELD.text} hint={<span id={`${FIELD.text}-uputa`}>{t.form.hint}</span>} error={error("text")}>
        <Textarea
          id={FIELD.text}
          name="text"
          required
          rows={3}
          aria-invalid={error("text") ? true : undefined}
          aria-describedby={error("text") ? `${fieldErrorId(FIELD.text)} ${FIELD.text}-uputa` : `${FIELD.text}-uputa`}
          className="min-h-28! resize-y scroll-mb-4"
        />
      </Field>
      <div className="hidden" aria-hidden="true">
        <label htmlFor="komentar-website">Web</label>
        <input id="komentar-website" name="website" tabIndex={-1} autoComplete="off" />
      </div>
      {failure ? (
        <p role="alert" className="text-[15px] font-medium text-danger">
          {t.errors[failure]}
        </p>
      ) : null}
      <Button type="submit" disabled={!hydrated} aria-disabled={state === "busy" || undefined} className="w-full sm:w-auto sm:self-start sm:px-10">
        {state === "busy" ? t.form.sending : t.form.submit}
      </Button>
      <p role="status" className={state === "done" ? "font-medium text-teal-deep" : "sr-only"}>
        {state === "done" ? t.form.done : ""}
      </p>
    </form>
  );
}

/** Komentari od najstarijeg, pa obrazac. Vlastiti se komentar pojavi odmah nakon slanja, bez osvježavanja. */
export function Comments({ no, initial }: { no: number; initial: GalleryComment[] }) {
  const [added, setAdded] = useState<GalleryComment[]>([]);
  const section = useRef<HTMLElement>(null);
  const scrolled = useRef(false);
  const known = new Set(initial.map((comment) => comment.id));
  const comments = [...initial, ...added.filter((comment) => !known.has(comment.id))];

  // Komentari stižu nakon okvira stranice, pa ih poveznica „Komentiraj” u trenutku otvaranja ponekad još ne nađe.
  useEffect(() => {
    if (!scrolled.current && window.location.hash === "#komentari") section.current?.scrollIntoView();
    scrolled.current = true;
  }, []);

  return (
    <section ref={section} id="komentari" aria-labelledby="komentari-naslov" className="flex scroll-mt-6 flex-col gap-4">
      <h2 id="komentari-naslov" className="text-2xl font-extrabold leading-tight">
        {t.title} {comments.length > 0 ? <span className="text-plum-soft tabular-nums">{comments.length}</span> : null}
      </h2>
      {comments.length === 0 ? (
        <p className="text-plum-soft">{t.empty}</p>
      ) : (
        <ol className="flex flex-col gap-3">
          {comments.map((comment) => (
            <li key={comment.id} className="rounded-3xl bg-white pb-4 pl-5 pr-4 pt-2">
              <div className="flex items-start justify-between gap-3">
                <p className="flex min-w-0 flex-wrap items-baseline gap-x-2.5 pt-2.5">
                  <strong className="[overflow-wrap:anywhere]">{comment.author}</strong>
                  <time dateTime={comment.createdAt} className="text-sm text-plum-soft">
                    {dayText(comment.createdAt)}
                  </time>
                </p>
                <ReportButton no={no} comment={comment} className="shrink-0" />
              </div>
              <p className="mt-1 whitespace-pre-line leading-relaxed [overflow-wrap:anywhere]">{comment.text}</p>
            </li>
          ))}
        </ol>
      )}
      <CommentForm
        no={no}
        onAdded={(comment) => {
          setAdded((current) => [...current, comment]);
          setLive(no, { comments: comments.length + 1 });
        }}
      />
    </section>
  );
}
