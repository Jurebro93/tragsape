"use client";

import { useSyncExternalStore } from "react";
import { detectInAppBrowser, externalBrowserUrl } from "@/lib/in-app-browser";
import { wizard } from "@/messages/hr/wizard";

function subscribe() {
  return () => undefined;
}

/**
 * Napomena u pregledniku unutar Facebooka ili Instagrama. Na početku izrade (`start`) nudi otvaranje
 * u pravom pregledniku, dok još nema nacrta; na koraku s fotografijama samo kaže da se može preskočiti.
 */
export function InAppBrowserNote({ variant }: { variant: "start" | "photos" }) {
  const userAgent = useSyncExternalStore(subscribe, () => navigator.userAgent, () => "");
  const href = useSyncExternalStore(
    subscribe,
    () => externalBrowserUrl(window.location.href, navigator.userAgent),
    () => null,
  );
  if (!detectInAppBrowser(userAgent)) {
    return null;
  }
  const t = wizard.inApp;
  if (variant === "photos") {
    return <p className="rounded-2xl bg-butter px-4 py-3 text-[15px] leading-relaxed">{t.photos}</p>;
  }
  return (
    <div className="flex flex-col gap-2 rounded-2xl bg-butter p-4" role="note">
      <p className="font-display text-lg font-extrabold">{t.title}</p>
      <p className="text-[15px] leading-relaxed">{t.body}</p>
      {href ? (
        <a
          href={href}
          className="inline-flex min-h-11 items-center self-start rounded-full bg-terracotta px-5 font-bold text-white no-underline hover:bg-terracotta-deep"
        >
          {t.button}
        </a>
      ) : null}
      <p className="text-sm text-plum-soft">{t.manual}</p>
    </div>
  );
}
