"use client";

import { useRef, useState } from "react";
import { HeartIcon, HugIcon, PawReactionIcon } from "@/components/icons";
import { cn } from "@/lib/cn";
import { GALLERY_REACTIONS, type GalleryPhoto, type GalleryReaction } from "@/lib/pet-gallery";
import { petGallery } from "@/messages/hr/pet-gallery";
import { readCounts, toggledCounts } from "./gallery-logic";
import { markReaction, setLive, useLive, useMarked } from "./photo-store";
import { postJson } from "./post-json";

const t = petGallery.reactions;

const ICONS = { srce: HeartIcon, sapa: PawReactionIcon, zagrljaj: HugIcon } as const;

/**
 * Tri reakcije uz fotografiju. Oznaka i broj mijenjaju se odmah, a vraćaju ako ih poslužitelj ne primi.
 * `labels` uz ikonu ispisuje i naziv (stranica fotografije); na kartici naziv čuje samo čitač zaslona.
 */
export function Reactions({
  photo,
  labels = false,
  className,
}: {
  photo: Pick<GalleryPhoto, "no" | "reactions" | "comments" | "petName">;
  labels?: boolean;
  className?: string;
}) {
  const marked = useMarked(photo.no);
  const { reactions } = useLive(photo);
  const [failed, setFailed] = useState(false);
  /** Zahtjevi idu jedan za drugim: brzi dvostruki dodir inače bi mogao stići obrnutim redom. */
  const queue = useRef<Promise<void>>(Promise.resolve());
  const waiting = useRef(0);

  function toggle(kind: GalleryReaction) {
    const on = !marked.includes(kind);
    const before = reactions;
    setFailed(false);
    markReaction(photo.no, kind, on);
    setLive(photo.no, { reactions: toggledCounts(reactions, kind, on) });
    waiting.current += 1;
    queue.current = queue.current.then(async () => {
      const answer = await postJson("/api/pokazi-ljubimca/reakcija", { no: photo.no, kind, on });
      const counts = readCounts((answer as { reactions?: unknown } | null)?.reactions);
      waiting.current -= 1;
      if (!counts) {
        markReaction(photo.no, kind, !on);
        setLive(photo.no, { reactions: before });
        setFailed(true);
      } else if (waiting.current === 0) {
        setLive(photo.no, { reactions: counts });
      }
    });
  }

  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <div role="group" aria-label={t.label} className={labels ? "grid max-w-sm grid-cols-3 gap-2" : "flex flex-wrap gap-1.5"}>
        {GALLERY_REACTIONS.map((kind) => {
          const Icon = ICONS[kind];
          const on = marked.includes(kind);
          return (
            <button
              key={kind}
              type="button"
              aria-pressed={on}
              aria-label={`${t.names[kind]}, ${reactions[kind]}`}
              onClick={() => toggle(kind)}
              className={cn(
                "group inline-flex cursor-pointer items-center justify-center border-2 text-[15px] font-bold tabular-nums transition-colors",
                labels ? "min-h-18 flex-col gap-1 rounded-3xl px-1 py-2.5" : "min-h-11 min-w-14 rounded-full px-3",
                on ? "border-terracotta bg-butter text-terracotta-deep" : "border-line bg-white text-plum hover:bg-butter",
              )}
            >
              <span className="flex items-center gap-1.5">
                <Icon size={labels ? 26 : 22} filled={on} className="shrink-0 transition-transform duration-200 ease-out group-active:scale-125 motion-reduce:transform-none" />
                {reactions[kind] > 0 ? reactions[kind] : null}
              </span>
              {labels ? <span className="text-sm">{t.names[kind]}</span> : null}
            </button>
          );
        })}
      </div>
      {/* Mjesto za poruku postoji od početka, da je čitač zaslona najavi. */}
      <p role="status" className={failed ? "text-sm font-medium text-danger" : "sr-only"}>
        {failed ? t.failed : ""}
      </p>
    </div>
  );
}
