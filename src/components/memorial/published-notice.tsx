"use client";

import { useSyncExternalStore } from "react";
import { memorial as messages } from "@/messages/hr/memorial";
import { ShareSheet } from "@/components/share-sheet";
import type { Visibility } from "@/lib/memorial";
import { fill } from "@/lib/text";
import { share } from "@/messages/hr/share";

function subscribe() {
  return () => undefined;
}

/** Potvrda odmah nakon objave. Čita adresu u pregledniku, pa ne utječe na predmemoriranje. */
export function PublishedNotice({
  name,
  slug,
  visibility,
  sharePath,
}: {
  name: string;
  slug: string;
  visibility: Visibility;
  /** Null kad se spomen ne dijeli poveznicom (privatni). */
  sharePath: string | null;
}) {
  const show = useSyncExternalStore(
    subscribe,
    () => new URLSearchParams(window.location.search).get("objavljeno") === "1",
    () => false,
  );
  // Adresa je upisana uz objavu i još čeka potvrdu (odluka vlasnika 14. 12. 2026.).
  const confirm = useSyncExternalStore(
    subscribe,
    () => new URLSearchParams(window.location.search).get("potvrda") === "1",
    () => false,
  );
  if (!show) {
    return null;
  }
  return (
    <div className="mx-5 mb-2 rounded-2xl bg-white px-4 py-3" role="status">
      <p className="font-display text-lg font-extrabold">{messages.publishedNotice.title}</p>
      <p className="text-[15px] text-plum-soft">{visibility === "private" ? messages.ownerBar.private : messages.publishedNotice.body}</p>
      {confirm ? <p className="mt-2 rounded-xl bg-butter px-3 py-2 text-[15px] font-medium">{messages.publishedNotice.confirm}</p> : null}
      {sharePath ? (
        <ShareSheet
          path={sharePath}
          title={name}
          text={fill(share.texts.memorial, { name })}
          imagePath={visibility === "public" ? `/kartica/${slug}/story` : undefined}
          label={share.publishedPrompt}
          variant="primary"
          className="mt-3 w-full"
        />
      ) : null}
    </div>
  );
}
