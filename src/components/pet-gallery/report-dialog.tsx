"use client";

import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { FlagIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import { fill } from "@/lib/text";
import { petGallery } from "@/messages/hr/pet-gallery";
import { postJson } from "./post-json";

const t = petGallery.report;

/** Tuđa fotografija i dijete na njoj su razlozi samo za fotografiju, a ne za komentar. */
const PHOTO_REASONS = ["neprimjereno", "tudja", "dijete", "drugo"] as const;
const COMMENT_REASONS = ["neprimjereno", "drugo"] as const;

/** „Prijavi” uz fotografiju ili komentar, s prozorom za razlog. */
export function ReportButton({ no, comment, className }: { no: number; comment?: { id: string; author: string }; className?: string }) {
  const id = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const done = useRef<HTMLParagraphElement>(null);
  const [state, setState] = useState<"idle" | "choose" | "busy" | "sent" | "missing" | "failed">("idle");

  // Gumb za slanje nakon prijave nestaje, pa fokus prelazi na potvrdu; tako je i čitač zaslona pročita.
  useEffect(() => {
    if (state === "sent") done.current?.focus();
  }, [state]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (state === "busy") return;
    const reason = new FormData(event.currentTarget).get("reason");
    if (!reason) {
      setState("choose");
      return;
    }
    setState("busy");
    const answer = (await postJson("/api/pokazi-ljubimca/prijava", { no, commentId: comment?.id, reason })) as { status?: unknown; error?: unknown } | null;
    setState(answer?.status === "sent" ? "sent" : answer?.error === "missing" ? "missing" : "failed");
  }

  const alert = state === "choose" ? t.choose : state === "missing" ? t.missing : state === "failed" ? t.failed : null;
  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        aria-label={comment ? fill(t.commentLabel, { author: comment.author }) : t.photoLabel}
        onClick={() => {
          setState("idle");
          dialog.current?.showModal();
        }}
        className={cn(
          "inline-flex min-h-11 cursor-pointer items-center gap-2 text-sm text-plum-soft underline-offset-4 hover:text-plum hover:underline",
          className,
        )}
      >
        <FlagIcon size={16} />
        {t.button}
      </button>
      <dialog
        ref={dialog}
        aria-labelledby={`${id}-naslov`}
        className="m-auto w-[min(26rem,calc(100%-2rem))] rounded-3xl bg-vanilla p-0 text-plum backdrop:bg-plum/40"
      >
        <form onSubmit={submit} className="flex flex-col gap-4 p-5">
          <h2 id={`${id}-naslov`} className="text-xl font-extrabold">
            {comment ? t.commentTitle : t.photoTitle}
          </h2>
          {state === "sent" ? (
            <p ref={done} tabIndex={-1} role="status" className="leading-relaxed outline-none">
              {t.done}
            </p>
          ) : (
            <fieldset className="flex flex-col">
              <legend className="mb-1 font-bold">{t.question}</legend>
              {(comment ? COMMENT_REASONS : PHOTO_REASONS).map((reason) => (
                <label key={reason} className="flex min-h-12 cursor-pointer items-center gap-3">
                  <input
                    type="radio"
                    name="reason"
                    value={reason}
                    onChange={() => setState((current) => (current === "choose" ? "idle" : current))}
                    className="size-5 shrink-0 cursor-pointer accent-terracotta"
                  />
                  {t.reasons[reason]}
                </label>
              ))}
            </fieldset>
          )}
          {alert ? (
            <p role="alert" className="text-[15px] font-medium text-danger">
              {alert}
            </p>
          ) : null}
          <div className="flex gap-2">
            {state === "sent" ? null : (
              <Button type="submit" size="md" aria-disabled={state === "busy" || undefined} className="flex-1">
                {state === "busy" ? t.sending : t.submit}
              </Button>
            )}
            <Button variant="secondary" size="md" onClick={() => dialog.current?.close()} className="flex-1">
              {t.close}
            </Button>
          </div>
        </form>
      </dialog>
    </>
  );
}
