"use client"; // Granica greške mora biti klijentska komponenta.

import { useEffect } from "react";
import { LogoMark, PawTrail } from "@/components/icons";
import { buttonClass } from "@/components/ui/button";
import { CONTACT_EMAIL } from "@/lib/contact";
import { fill } from "@/lib/text";
import { common } from "@/messages/hr/common";
import "./globals.css";

/**
 * Greška u samom korijenskom okviru: ova stranica ga zamjenjuje, pa sama donosi <html>, <body> i
 * stilove. Fontovi korijenskog okvira ovdje nisu učitani; tokeni padaju na sistemska pisma, koja
 * imaju č, ć, ž, š i đ. Poveznice su obične (<a>), jer usmjerivač možda nije ispravan.
 */
export default function GlobalError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <html lang="hr" translate="no" className="h-full antialiased">
      <body className="flex min-h-full flex-col">
        <title>{`${common.errors.crashTitle} - ${common.brand}`}</title>
        <main className="mx-auto flex w-full max-w-xl flex-1 flex-col items-start gap-5 px-5 pb-16 pt-6">
          <span className="inline-flex min-h-11 items-center gap-2 text-plum">
            <LogoMark size={28} className="text-terracotta" />
            <span className="font-display text-xl font-extrabold tracking-tight">{common.brand}</span>
          </span>
          <PawTrail className="mt-4 h-auto w-40 text-sun" />
          <h1 className="text-4xl font-extrabold">{common.errors.crashTitle}</h1>
          <p className="text-lg leading-relaxed text-plum-soft">{fill(common.errors.crashBody, { email: CONTACT_EMAIL })}</p>
          <div className="flex w-full flex-col gap-3 sm:w-auto sm:flex-row">
            <button type="button" onClick={() => retry()} className={buttonClass("primary")}>
              {common.errors.retry}
            </button>
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- usmjerivač možda ne radi; puno učitavanje je namjerno */}
            <a href="/" className={buttonClass("secondary")}>
              {common.nav.home}
            </a>
          </div>
        </main>
      </body>
    </html>
  );
}
