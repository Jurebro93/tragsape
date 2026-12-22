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
 * zatvaranjem preglednika) i ne pokazuje se nakon poslane prijave.
 *
 * Izvorni `<dialog>` sam zadržava tipku Tab u prozoru, zatvara se tipkom Esc i vraća fokus na prijašnje
 * mjesto. Sadržaj se dodaje tek u već otvoren prozor, da fokus dobije polje za e-mail.
 */
export function NewsletterPopup() {
  const pathname = usePathname();
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  /** Vrijeme već provedeno na stranicama na kojima se prozor nudi. */
  const spent = useRef(0);
  /** Je li pritisak počeo na pozadini: označavanje teksta koje završi izvan prozora ne smije ga zatvoriti. */
  const pressedOutside = useRef(false);

  useEffect(() => {
    // Otvoren prozor ne smije prekriti stranicu na koju je posjetitelj upravo prešao (poveznica u obrascu).
    dialog.current?.close();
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
      dialog.current?.showModal();
      setOpen(true);
    };
    let timer = window.setTimeout(tryOpen, popupDelay(spent.current));
    return () => {
      window.clearTimeout(timer);
      spent.current += Date.now() - since;
    };
  }, [pathname]);

  const close = () => dialog.current?.close();

  return (
    <dialog
      ref={dialog}
      aria-labelledby="newsletter-popup-title"
      onClose={() => setOpen(false)}
      onPointerDown={(event) => {
        // Sam <dialog> je zatamnjena pozadina; sadržaj prekriva cijeli prozor.
        pressedOutside.current = event.target === event.currentTarget;
      }}
      onClick={(event) => {
        if (pressedOutside.current && event.target === event.currentTarget) close();
      }}
      className="mx-auto mb-3 mt-auto w-[min(28rem,calc(100%-2rem))] rounded-[32px] bg-vanilla p-0 text-plum backdrop:bg-plum/40 sm:my-auto"
    >
      {open ? (
        <div className="relative flex flex-col gap-4 p-6 sm:p-7">
          <button
            type="button"
            aria-label={t.close}
            onClick={close}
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
            onClick={close}
            className="min-h-11 cursor-pointer self-center text-[15px] font-semibold text-plum-soft underline underline-offset-4"
          >
            {t.notNow}
          </button>
        </div>
      ) : null}
    </dialog>
  );
}
