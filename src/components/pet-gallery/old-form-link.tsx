"use client";

import type { Route } from "next";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { carryAttribution } from "@/lib/attribution";

/**
 * Obrazac je nekad bio na samoj galeriji (`/pokazi-ljubimca#posalji`), a ta adresa stoji u starim objavama i
 * e-mailovima. Dio iza # poslužitelj ne vidi, pa na novu stranicu vodi preglednik, zajedno s izvorom posjeta.
 */
export function OldFormLink() {
  const router = useRouter();
  useEffect(() => {
    const open = () => {
      if (window.location.hash === "#posalji") {
        router.replace(carryAttribution("/pokazi-ljubimca/objavi", window.location.search) as Route);
      }
    };
    open();
    window.addEventListener("hashchange", open);
    return () => window.removeEventListener("hashchange", open);
  }, [router]);
  return null;
}
