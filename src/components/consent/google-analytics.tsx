"use client";

import { usePathname } from "next/navigation";
import { useEffect, useSyncExternalStore } from "react";
import { readConsent, subscribeConsent } from "@/components/consent/consent-store";
import { trackedPageLocation } from "@/components/consent/private-hash";
import { pageViewAllowedPath, trackingAllowedPath, validGaId } from "@/lib/consent";

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
  }
}

const GA_ID = validGaId(process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID);

/** Googleov standardni učitavač gtag.js, napisan bez umetnutog HTML-a. */
function loadGtag(id: string): void {
  if (window.gtag) {
    return;
  }
  window.dataLayer = window.dataLayer ?? [];
  window.gtag = function gtag() {
    // gtag.js očekuje izvorni objekt `arguments`, ne polje.
    // eslint-disable-next-line prefer-rest-params
    window.dataLayer?.push(arguments);
  };
  const script = document.createElement("script");
  script.async = true;
  script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(id)}`;
  document.head.appendChild(script);
  window.gtag("js", new Date());
  // Pregled stranice šaljemo sami, samo na dopuštenim stranicama; bez Google signala i personalizacije oglasa.
  window.gtag("config", id, {
    send_page_view: false,
    allow_google_signals: false,
    allow_ad_personalization_signals: false,
  });
}

/**
 * Google Analytics 4: samo uz privolu, samo na javnim informativnim stranicama (`trackingAllowedPath`)
 * i samo kad je postavljen NEXT_PUBLIC_GA_MEASUREMENT_ID. Kad posjetitelj iz takve stranice prijeđe na
 * spomen, račun ili drugu zatvorenu stranicu, Googleova zastavica `ga-disable-<ID>` zaustavlja svako slanje.
 * Na stranici zahvale nakon plaćanja ide samo kupnja, bez pregleda stranice (`pageViewAllowedPath`).
 */
export function GoogleAnalytics() {
  const pathname = usePathname();
  const consent = useSyncExternalStore(subscribeConsent, readConsent, () => null);
  useEffect(() => {
    if (!GA_ID) {
      return;
    }
    const allowed = consent === "granted" && trackingAllowedPath(pathname);
    (window as unknown as Record<string, boolean>)[`ga-disable-${GA_ID}`] = !allowed;
    if (!allowed) {
      return;
    }
    // Prije učitavanja i slanja: dio adrese iza # (može nositi ime ljubimca) nikad ne ide Googleu.
    const pageLocation = trackedPageLocation();
    loadGtag(GA_ID);
    if (pageViewAllowedPath(pathname)) {
      window.gtag?.("event", "page_view", {
        page_location: pageLocation,
        page_path: pathname,
        page_title: document.title,
      });
    }
  }, [pathname, consent]);
  return null;
}
