"use client";

import { usePathname } from "next/navigation";
import { useEffect, useSyncExternalStore } from "react";
import { readConsent, subscribeConsent } from "@/components/consent/consent-store";
import { stashPrivateHash } from "@/components/consent/private-hash";
import { pageViewAllowedPath, trackingAllowedPath, validPixelId } from "@/lib/consent";

type Fbq = ((...args: unknown[]) => void) & { callMethod?: (...args: unknown[]) => void; queue: unknown[]; loaded: boolean; disablePushState?: boolean; version: string; push: unknown };

declare global {
  interface Window {
    fbq?: Fbq;
    _fbq?: Fbq;
  }
}

const PIXEL_ID = validPixelId(process.env.NEXT_PUBLIC_META_PIXEL_ID);

/** Metin standardni učitavač, napisan bez umetnutog HTML-a. */
function loadPixel(id: string): void {
  if (window.fbq) {
    return;
  }
  const fbq = function (...args: unknown[]) {
    if (fbq.callMethod) {
      fbq.callMethod(...args);
    } else {
      fbq.queue.push(args);
    }
  } as Fbq;
  fbq.push = fbq;
  fbq.loaded = true;
  fbq.version = "2.0";
  fbq.queue = [];
  // Pixel inače sam šalje PageView pri svakoj promjeni adrese unutar aplikacije, i na stranicama na
  // kojima se ne smije mjeriti i prije nego što se dio iza # makne. Pregled stranice šaljemo samo mi.
  fbq.disablePushState = true;
  window.fbq = fbq;
  window._fbq = fbq;
  const script = document.createElement("script");
  script.async = true;
  script.src = "https://connect.facebook.net/en_US/fbevents.js";
  document.head.appendChild(script);
  // Bez automatskog prikupljanja podataka s gumba i obrazaca; šalju se samo pregledi stranica.
  fbq("set", "autoConfig", false, id);
  fbq("init", id);
}

/**
 * Meta Pixel: samo uz privolu, samo na javnim informativnim stranicama (`trackingAllowedPath`) i samo
 * kad je postavljen NEXT_PUBLIC_META_PIXEL_ID. Na svakoj takvoj stranici šalje se PageView, osim na
 * stranici zahvale nakon plaćanja (`pageViewAllowedPath`): ondje ide samo kupnja (`trackPurchase`).
 */
export function MetaPixel() {
  const pathname = usePathname();
  const consent = useSyncExternalStore(subscribeConsent, readConsent, () => null);
  useEffect(() => {
    if (!PIXEL_ID || consent !== "granted" || !trackingAllowedPath(pathname)) {
      return;
    }
    // Pixel adresu čita sam: dio iza # (može nositi ime ljubimca) miče se prije učitavanja i slanja.
    stashPrivateHash();
    loadPixel(PIXEL_ID);
    if (pageViewAllowedPath(pathname)) {
      window.fbq?.("track", "PageView");
    }
  }, [pathname, consent]);
  return null;
}
