"use client";

import Link from "next/link";
import { useEffect, useRef, useSyncExternalStore } from "react";
import { readConsent, saveConsent, subscribeConsent } from "@/components/consent/consent-store";
import type { Consent } from "@/lib/consent";
import { common } from "@/messages/hr/common";

const text = common.cookieNotice;

const NOTICE_ID = "izbor-kolacica";
const TITLE_ID = "izbor-kolacica-naslov";

const server = () => "granted" as const;

/** Gumb „Postavke kolačića” koji je obavijest otvorio: nakon izbora fokus se vraća na njega, a ne na vrh stranice. */
let opener: HTMLElement | null = null;

function choose(value: Consent): void {
  const back = opener;
  opener = null;
  saveConsent(value);
  back?.focus({ preventScroll: true });
}

/**
 * Izbor kolačića. Nužni kolačići rade uvijek; Meta Pixel i Google Analytics učitavaju se tek nakon
 * „Prihvaćam”. Oba gumba su jednako istaknuta, a izbor se mijenja u podnožju („Postavke kolačića”).
 *
 * Okvir s `aria-live` postoji od početka, a obavijest se u njega doda nakon učitavanja: čitač zaslona
 * je tada najavi, a fokus ostaje gdje jest.
 */
export function CookieNotice() {
  const consent = useSyncExternalStore(subscribeConsent, readConsent, server);
  return <div aria-live="polite">{consent ? null : <Notice />}</div>;
}

function Notice() {
  const box = useRef<HTMLElement>(null);
  // Polje na koje posjetitelj dođe tipkom Tab ili dodirom ne smije ostati ispod obavijesti: dok je
  // otvorena, preglednik pri pomicanju do fokusa ostavi toliko mjesta pri dnu.
  useEffect(() => {
    const node = box.current;
    if (!node) {
      return;
    }
    const root = document.documentElement;
    const observer = new ResizeObserver(() => {
      root.style.scrollPaddingBottom = `${node.offsetHeight + 24}px`;
    });
    observer.observe(node);
    return () => {
      observer.disconnect();
      root.style.removeProperty("scroll-padding-bottom");
    };
  }, []);
  const button =
    "min-h-11 flex-1 cursor-pointer whitespace-nowrap rounded-full bg-white px-2 text-sm font-bold text-plum hover:bg-butter focus-visible:outline-butter";
  return (
    <section
      ref={box}
      id={NOTICE_ID}
      tabIndex={-1}
      aria-labelledby={TITLE_ID}
      className="fixed inset-x-2 bottom-[calc(0.5rem+env(safe-area-inset-bottom))] z-50 flex flex-col gap-1.5 rounded-3xl border border-white/25 bg-plum px-3 pb-2 pt-2.5 text-white shadow-lg focus:outline-none sm:left-auto sm:right-4 sm:w-[27rem]"
    >
      <p className="text-[13px] leading-snug">
        <strong id={TITLE_ID}>{text.title}</strong> {text.body}
      </p>
      <div className="flex items-center gap-1.5">
        <Link
          href="/kolacici"
          className="flex min-h-11 items-center text-[13px] leading-tight text-butter underline underline-offset-4 focus-visible:outline-butter"
        >
          {text.more}
        </Link>
        {/* Jednaka širina, boja i slova: odbiti je jednako lako kao prihvatiti. */}
        <button type="button" className={button} onClick={() => choose("denied")}>
          {text.deny}
        </button>
        <button type="button" className={button} onClick={() => choose("granted")}>
          {text.accept}
        </button>
      </div>
    </section>
  );
}

/** Gumb u podnožju: ponovno otvara izbor kolačića i vodi fokus na njega, jer ga je posjetitelj zatražio. */
export function CookieSettingsButton() {
  return (
    <button
      type="button"
      onClick={(event) => {
        opener = event.currentTarget;
        saveConsent(null);
        requestAnimationFrame(() => document.getElementById(NOTICE_ID)?.focus());
      }}
      className="inline-flex min-h-11 cursor-pointer items-center text-left text-white underline-offset-4 hover:underline"
    >
      {common.footer.cookieSettings}
    </button>
  );
}
