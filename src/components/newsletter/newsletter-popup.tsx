"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { NewsletterForm } from "@/components/newsletter/newsletter-form";
import { newsletterPopupExcluded, popupDelay, popupWouldInterrupt } from "@/components/newsletter/popup-paths";
import { markNewsletterOfferSeen, newsletterOfferSeen } from "@/components/newsletter/popup-seen";
import { newsletter as t } from "@/messages/hr/newsletter";

/** Razmak između pokušaja dok posjetitelj nešto ispunjava. */
const RETRY_MS = 15_000;

/**
 * Skočni prozor s prijavom na newsletter nakon 30 sekundi na stranicama na kojima se nudi; vrijeme na
 * ostalim stranicama se ne broji. Pokazuje se najviše jednom po posjetu (oznaka u sessionStorage nestaje
 * zatvaranjem preglednika), ne pokazuje se nakon poslane prijave i zatvara se tipkom Esc.
 */
export function NewsletterPopup() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  /** Vrijeme već provedeno na stranicama na kojima se prozor nudi. */
  const spent = useRef(0);

  useEffect(() => {
    if (newsletterPopupExcluded(pathname) || newsletterOfferSeen()) {
      return;
    }
    const since = Date.now();
    const tryOpen = () => {
      if (newsletterOfferSeen()) {
        return;
      }
      if (popupWouldInterrupt(document)) {
        timer = window.setTimeout(tryOpen, RETRY_MS);
        return;
      }
      markNewsletterOfferSeen();
      setOpen(true);
    };
    let timer = window.setTimeout(tryOpen, popupDelay(spent.current));
    return () => {
      window.clearTimeout(timer);
      spent.current += Date.now() - since;
    };
  }, [pathname]);

  useEffect(() => {
    if (!open) {
      return;
    }
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  if (!open) {
    return null;
  }
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-plum/40 p-3 sm:items-center sm:p-6" onClick={() => setOpen(false)}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="newsletter-popup-title"
        onClick={(event) => event.stopPropagation()}
        className="relative flex w-full max-w-md flex-col gap-4 rounded-[32px] bg-vanilla p-6 shadow-[0_24px_60px_-20px_rgba(51,36,43,0.6)] sm:p-7"
      >
        <button
          type="button"
          aria-label={t.close}
          onClick={() => setOpen(false)}
          className="absolute right-3 top-3 flex size-11 cursor-pointer items-center justify-center rounded-full text-2xl text-plum-soft hover:bg-butter"
        >
          <span aria-hidden="true">×</span>
        </button>
        <span className="text-sm font-bold uppercase tracking-[0.08em] text-terracotta">{t.eyebrow}</span>
        <h2 id="newsletter-popup-title" className="pr-10 font-display text-2xl font-extrabold leading-tight">
          {t.popupTitle}
        </h2>
        <p className="leading-relaxed text-plum-soft">{t.lead}</p>
        <NewsletterForm source="popup" autoFocus />
        <button
          type="button"
          onClick={() => setOpen(false)}
          className="min-h-11 cursor-pointer self-center text-[15px] font-semibold text-plum-soft underline underline-offset-4"
        >
          {t.notNow}
        </button>
      </div>
    </div>
  );
}
