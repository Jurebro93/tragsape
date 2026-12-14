"use client";

import { readConsent } from "@/components/consent/consent-store";
import { trackingAllowedPath, validPixelId } from "@/lib/consent";

const PIXEL_ID = validPixelId(process.env.NEXT_PUBLIC_META_PIXEL_ID);

/**
 * Događaji za mjerenje oglasa (Meta Pixel) i GA4. Šalje se samo uz privolu, samo na stranicama iz
 * `trackingAllowedPath` i samo ako su Pixel ili GA4 već učitani (`MetaPixel` i `GoogleAnalytics`).
 * GA4 dobiva samo naziv događaja. Meti se uz događaj šalje i e-mail iz obrasca (odluka vlasnika
 * 14. 12. 2026.); Pixel ga prije slanja sažme (SHA-256). Ime ljubimca i sadržaj se nikad ne šalju.
 */
export const TRACKED_EVENTS = {
  /** Posjetitelj je poslao trag na Veliku livadu (prije potvrde e-mailom). */
  meadowTrail: { pixel: "TragNaLivadi", ga: "trag_na_livadi" },
  /** Posjetitelj je na /izradi poslao prvi korak i time započeo spomen (i anonimni račun). */
  startMemorial: { pixel: "PocetakIzrade", ga: "pocetak_izrade" },
  /** Posjetitelj je ostavio e-mail u obrascu na javnoj stranici (newsletter, pitanje, kod za popust). */
  emailLeft: { pixel: "OstavljenEmail", ga: "ostavljen_email" },
} as const;

export function trackEvent(event: keyof typeof TRACKED_EVENTS, email?: string): void {
  if (readConsent() !== "granted" || !trackingAllowedPath(window.location.pathname)) {
    return;
  }
  const names = TRACKED_EVENTS[event];
  const em = email?.trim().toLowerCase();
  if (PIXEL_ID && em && em.includes("@")) {
    // Ručno napredno povezivanje: e-mail ide uz sljedeći događaj, sažet u pregledniku.
    window.fbq?.("init", PIXEL_ID, { em });
  }
  window.fbq?.("trackCustom", names.pixel);
  window.gtag?.("event", names.ga);
}
