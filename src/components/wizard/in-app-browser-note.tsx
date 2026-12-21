"use client";

import { useSyncExternalStore } from "react";
import { detectInAppBrowser } from "@/lib/in-app-browser";
import { wizard } from "@/messages/hr/wizard";

function subscribe() {
  return () => undefined;
}

/**
 * Napomena u pregledniku unutar Facebooka ili Instagrama, tek na koraku s fotografijama: ondje biranje
 * fotografije zna zapeti. Ne nudi otvaranje u drugom pregledniku, jer nacrt pripada sesiji ovog
 * preglednika; kaže samo da se može nastaviti bez fotografije.
 */
export function InAppBrowserNote() {
  const userAgent = useSyncExternalStore(subscribe, () => navigator.userAgent, () => "");
  if (!detectInAppBrowser(userAgent)) {
    return null;
  }
  return (
    <p className="rounded-2xl bg-butter px-4 py-3 text-[15px] leading-relaxed" role="note">
      {wizard.inApp.photos}
    </p>
  );
}
