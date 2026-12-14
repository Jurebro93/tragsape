"use client";

import Link from "next/link";
import { useId, useRef, useState } from "react";
import { trackEvent } from "@/components/consent/track-event";
import { FlagIcon } from "@/components/icons";
import { Button, buttonClass } from "@/components/ui/button";
import { Input } from "@/components/ui/field";
import { cn } from "@/lib/cn";
import { checkCorrectionMessage, isCorrectionEmail } from "@/lib/corrections";
import { fill } from "@/lib/text";
import { useHydrated } from "@/lib/use-hydrated";
import { corrections as t } from "@/messages/hr/corrections";

type Step = { kind: "form" } | { kind: "thanks"; token: string | null } | { kind: "coupon"; email: string };
type ErrorKey = keyof typeof t.errors;

/**
 * Gumb „Prijavi netočan podatak” s prozorom: opis netočnosti, zahvala i neobavezan e-mail za kod
 * za popust. Prijava ide adminu i ne objavljuje se.
 */
export function CorrectionReport({
  subject,
  percent,
  className,
}: {
  /** Na što se prijava odnosi: naziv ustanove ili naslov članka. */
  subject?: string;
  /** Popust u kodu; dolazi s poslužitelja. */
  percent: number;
  className?: string;
}) {
  const id = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const startedAt = useRef(0);
  const [step, setStep] = useState<Step>({ kind: "form" });
  const [error, setError] = useState<ErrorKey | null>(null);
  const [busy, setBusy] = useState(false);
  const hydrated = useHydrated();

  function open() {
    setError(null);
    if (step.kind === "coupon") setStep({ kind: "form" });
    dialog.current?.showModal();
  }

  function close() {
    dialog.current?.close();
  }

  async function post(url: string, body: Record<string, unknown>): Promise<{ data: Record<string, unknown>; ok: boolean }> {
    const response = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    return { data: (await response.json().catch(() => ({}))) as Record<string, unknown>, ok: response.ok };
  }

  function showError(data: Record<string, unknown>) {
    const key = typeof data.error === "string" && data.error in t.errors ? (data.error as ErrorKey) : "failed";
    setError(key);
  }

  async function sendReport(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const message = checkCorrectionMessage(form.get("message"));
    if (!message.ok) {
      setError("message");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const { data, ok } = await post("/api/ispravci", {
        message: message.message,
        subject: subject ?? null,
        page: window.location.pathname,
        website: form.get("website") ?? "",
        // Trajanje mjeri preglednik sam, pa krivo namješten sat uređaja ne smeta.
        elapsedMs: startedAt.current ? Date.now() - startedAt.current : 0,
      });
      if (ok && data.status === "sent") setStep({ kind: "thanks", token: typeof data.token === "string" ? data.token : null });
      else showError(data);
    } catch {
      setError("failed");
    } finally {
      setBusy(false);
    }
  }

  async function sendCoupon(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (step.kind !== "thanks") return;
    const form = new FormData(event.currentTarget);
    const email = String(form.get("email") ?? "").trim();
    if (!isCorrectionEmail(email)) {
      setError("email");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const { data, ok } = await post("/api/ispravci/kupon", {
        token: step.token,
        email,
        newsletter: form.get("newsletter") === "on",
      });
      if (ok && data.status === "sent") {
        setStep({ kind: "coupon", email });
        trackEvent("emailLeft", email);
      }
      else showError(data);
    } catch {
      setError("failed");
    } finally {
      setBusy(false);
    }
  }

  const errorText = error ? <p role="alert" className="text-sm font-medium text-danger">{t.errors[error]}</p> : null;

  return (
    <>
      <button
        type="button"
        onClick={open}
        disabled={!hydrated}
        aria-haspopup="dialog"
        className={cn(
          "inline-flex min-h-11 cursor-pointer items-center gap-2 self-start rounded-full border-2 border-plum bg-white px-4 text-[15px] font-bold text-plum hover:bg-butter disabled:cursor-default",
          className,
        )}
      >
        <FlagIcon size={18} aria-hidden="true" />
        {t.button}
      </button>
      <dialog
        ref={dialog}
        aria-labelledby={`${id}-naslov`}
        onClose={() => setError(null)}
        className="m-auto w-[min(32rem,calc(100%-2rem))] rounded-3xl bg-vanilla p-0 text-plum backdrop:bg-plum/40"
      >
        <div className="flex flex-col gap-4 p-5 sm:p-6">
          <div className="flex items-start justify-between gap-3">
            <h2 id={`${id}-naslov`} className="font-display text-xl font-extrabold">
              {step.kind === "form" ? t.title : t.thanksTitle}
            </h2>
            <button
              type="button"
              onClick={close}
              className="-mr-2 -mt-1 min-h-11 min-w-11 shrink-0 cursor-pointer rounded-full text-2xl leading-none hover:bg-butter"
              aria-label={t.close}
            >
              ×
            </button>
          </div>

          {step.kind === "form" ? (
            <form
              onSubmit={sendReport}
              onFocus={() => {
                if (startedAt.current === 0) startedAt.current = Date.now();
              }}
              className="flex flex-col gap-3"
              noValidate
            >
              <p className="text-[15px] leading-relaxed text-plum-soft">{t.lead}</p>
              {subject ? <p className="text-[15px] font-bold">{subject}</p> : null}
              <label htmlFor={`${id}-poruka`} className="flex flex-col gap-1.5 text-[15px] font-bold">
                {t.messageLabel}
                <textarea
                  id={`${id}-poruka`}
                  name="message"
                  rows={4}
                  maxLength={2000}
                  placeholder={t.messagePlaceholder}
                  className="rounded-2xl border-2 border-line bg-white px-4 py-3 text-[16px] font-normal text-plum"
                />
              </label>
              <div className="hidden" aria-hidden="true">
                <label htmlFor={`${id}-website`}>Web</label>
                <input id={`${id}-website`} name="website" tabIndex={-1} autoComplete="off" />
              </div>
              {errorText}
              <Button type="submit" disabled={busy} className="self-start">
                {busy ? t.sending : t.submit}
              </Button>
            </form>
          ) : step.kind === "thanks" ? (
            <form onSubmit={sendCoupon} className="flex flex-col gap-3" noValidate>
              <p className="text-[15px] leading-relaxed">{t.thanksBody}</p>
              <p className="rounded-2xl bg-mint px-4 py-3 text-[15px] font-medium leading-relaxed">
                {fill(t.couponLead, { percent })}
              </p>
              <label htmlFor={`${id}-email`} className="flex flex-col gap-1.5 text-[15px] font-bold">
                {t.emailLabel}
                <Input
                  id={`${id}-email`}
                  name="email"
                  type="email"
                  inputMode="email"
                  autoComplete="email"
                  maxLength={254}
                  placeholder={t.emailPlaceholder}
                  className="font-normal text-plum"
                />
              </label>
              <label className="flex items-start gap-3 text-[14px] leading-snug text-plum-soft">
                <input type="checkbox" name="newsletter" className="mt-0.5 size-5 shrink-0 accent-terracotta" />
                <span>{t.newsletter}</span>
              </label>
              <p className="text-[13px] leading-snug text-plum-soft">
                {t.emailNotice}{" "}
                <Link href="/privatnost" className="text-teal underline underline-offset-2">
                  {t.privacyLink}
                </Link>
              </p>
              {errorText}
              <div className="flex flex-wrap items-center gap-3">
                <Button type="submit" disabled={busy}>
                  {busy ? t.sending : t.couponSubmit}
                </Button>
                <button type="button" onClick={close} className={buttonClass("quiet")}>
                  {t.noThanks}
                </button>
              </div>
            </form>
          ) : (
            <div className="flex flex-col gap-3">
              <p role="status" className="rounded-2xl bg-mint px-4 py-3 text-[15px] font-medium leading-relaxed">
                {fill(t.couponSent, { email: step.email })}
              </p>
              <Button onClick={close} className="self-start">
                {t.close}
              </Button>
            </div>
          )}
        </div>
      </dialog>
    </>
  );
}
