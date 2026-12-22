"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { articleSlugFromPath, type CountedPage } from "@/lib/counted-pages";

function sendView(view: { page: CountedPage; clanak?: string }): void {
  const body = JSON.stringify(view);
  if (!navigator.sendBeacon?.("/api/brojac", new Blob([body], { type: "application/json" }))) {
    void fetch("/api/brojac", { method: "POST", headers: { "Content-Type": "application/json" }, body, keepalive: true }).catch(() => {});
  }
}

/** Javlja brojaču da je stranica otvorena (za lijevak u adminu). Bez kolačića i bez podataka o posjetitelju. */
export function PageBeacon({ page }: { page: CountedPage }) {
  useEffect(() => {
    sendView({ page });
  }, [page]);
  return null;
}

/**
 * Brojač za cijelu skupinu stranica (Vodič, imenik), u njezinu `layout.tsx`: jedno otvaranje po promjeni
 * adrese. Uz članak Vodiča šalje i njegovu adresu, za popis najčitanijih članaka.
 */
export function SectionBeacon({ section }: { section: "/vodic" | "/imenik" }) {
  const pathname = usePathname();
  useEffect(() => {
    const article = section === "/vodic" ? articleSlugFromPath(pathname) : null;
    sendView(article ? { page: section, clanak: article } : { page: section });
  }, [section, pathname]);
  return null;
}
