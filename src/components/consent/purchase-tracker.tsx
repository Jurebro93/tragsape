"use client";

import { useEffect } from "react";
import { trackPurchase } from "@/components/consent/track-event";

/** Jednom po narudžbi javlja kupnju (uz privolu); ponovno učitavanje stranice ne broji je dvaput. */
export function PurchaseTracker({ orderId, totalCents }: { orderId: string; totalCents: number }) {
  useEffect(() => {
    const key = `trag-sape-kupnja-${orderId}`;
    try {
      if (window.sessionStorage.getItem(key)) return;
      window.sessionStorage.setItem(key, "1");
    } catch {
      // Bez pohrane se kupnja može izbrojiti dvaput pri osvježavanju; Meta ih spaja po oznaci narudžbe.
    }
    trackPurchase(orderId, totalCents);
  }, [orderId, totalCents]);
  return null;
}
