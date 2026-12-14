"use client";

import { readConsent } from "@/components/consent/consent-store";
import { trackingAllowedPath } from "@/lib/consent";

/**
 * Događaji za mjerenje oglasa (Meta Pixel) i GA4, bez ikakvih osobnih podataka: samo naziv
 * događaja. Šalje se samo uz privolu, samo na stranicama iz `trackingAllowedPath` i samo ako su
 * Pixel ili GA4 već učitani (učitavaju ih `MetaPixel` i `GoogleAnalytics`).
 */
export const TRACKED_EVENTS = {
  /** Posjetitelj je poslao trag na Veliku livadu (prije potvrde e-mailom). */
  meadowTrail: { pixel: "TragNaLivadi", ga: "trag_na_livadi" },
  /** Posjetitelj je na /izradi poslao prvi korak i time započeo spomen (i anonimni račun). */
  startMemorial: { pixel: "PocetakIzrade", ga: "pocetak_izrade" },
} as const;

export function trackEvent(event: keyof typeof TRACKED_EVENTS): void {
  if (readConsent() !== "granted" || !trackingAllowedPath(window.location.pathname)) {
    return;
  }
  const names = TRACKED_EVENTS[event];
  window.fbq?.("trackCustom", names.pixel);
  window.gtag?.("event", names.ga);
}
