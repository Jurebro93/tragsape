"use client";

import Link from "next/link";
import { useSyncExternalStore } from "react";
import { readConsent, saveConsent, subscribeConsent } from "@/components/consent/consent-store";
import { common } from "@/messages/hr/common";

const server = () => "granted" as const;

/**
 * Izbor kolačića. Nužni kolačići rade uvijek; Meta Pixel (mjerenje oglasa) učitava se tek nakon
 * „Prihvaćam”. Oba gumba su jednako istaknuta, a izbor se mijenja u podnožju („Postavke kolačića”).
 */
export function CookieNotice() {
  const consent = useSyncExternalStore(subscribeConsent, readConsent, server);
  if (consent) {
    return null;
  }
  const button = "min-h-11 flex-1 rounded-full bg-white px-4 text-sm font-bold text-plum sm:flex-none";
  return (
    <div
      role="region"
      aria-label={common.footer.cookies}
      className="fixed inset-x-3 bottom-3 z-50 mx-auto flex max-w-xl flex-col gap-3 rounded-3xl bg-plum p-4 text-white shadow-lg sm:flex-row sm:items-center"
    >
      <p className="text-[13px] leading-snug">
        {common.cookieNotice.body}{" "}
        <Link href="/kolacici" className="text-butter underline underline-offset-4">
          {common.cookieNotice.more}
        </Link>
      </p>
      <div className="flex shrink-0 gap-2">
        <button type="button" className={button} onClick={() => saveConsent("denied")}>
          {common.cookieNotice.deny}
        </button>
        <button type="button" className={button} onClick={() => saveConsent("granted")}>
          {common.cookieNotice.accept}
        </button>
      </div>
    </div>
  );
}

/** Gumb u podnožju: ponovno otvara izbor kolačića. */
export function CookieSettingsButton() {
  return (
    <button type="button" onClick={() => saveConsent(null)} className="cursor-pointer py-2 text-left text-white underline-offset-4 hover:underline">
      {common.footer.cookieSettings}
    </button>
  );
}
