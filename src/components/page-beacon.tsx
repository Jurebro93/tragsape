"use client";

import { useEffect } from "react";
import type { CountedPage } from "@/lib/counted-pages";

/** Javlja brojaču da je stranica otvorena (za lijevak u adminu). Bez kolačića i bez podataka o posjetitelju. */
export function PageBeacon({ page }: { page: CountedPage }) {
  useEffect(() => {
    const body = JSON.stringify({ page });
    if (!navigator.sendBeacon?.("/api/brojac", new Blob([body], { type: "application/json" }))) {
      void fetch("/api/brojac", { method: "POST", headers: { "Content-Type": "application/json" }, body, keepalive: true }).catch(() => {});
    }
  }, [page]);
  return null;
}
