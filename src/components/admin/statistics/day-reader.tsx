"use client";

import { useState, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";

/**
 * Čitač dana iznad poslužiteljski iscrtanog grafa: dodir, miš ili strelice biraju dan, a iznad grafa piše
 * njegova brojka. Stupac na mobitelu je širok par točaka, pa se bira najbliži dan, a ne sam stupac.
 */
export function DayReader({
  label,
  texts,
  resting,
  children,
}: {
  label: string;
  /** Tekst svakog dana redom, npr. „34 · pon 15. 12.". */
  texts: string[];
  /** Što piše dok nijedan dan nije odabran. */
  resting: string;
  children: ReactNode;
}) {
  const [selected, setSelected] = useState<number | null>(null);
  const last = texts.length - 1;
  const current = selected ?? last;

  const pick = (event: PointerEvent<HTMLDivElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    if (box.width > 0) {
      const at = Math.floor(((event.clientX - box.left) / box.width) * texts.length);
      setSelected(Math.min(last, Math.max(0, at)));
    }
  };

  const move = (event: KeyboardEvent<HTMLDivElement>) => {
    const next =
      event.key === "ArrowLeft" || event.key === "ArrowDown"
        ? Math.max(0, current - 1)
        : event.key === "ArrowRight" || event.key === "ArrowUp"
          ? Math.min(last, current + 1)
          : event.key === "Home"
            ? 0
            : event.key === "End"
              ? last
              : null;
    if (next !== null) {
      event.preventDefault();
      setSelected(next);
    }
  };

  return (
    <div className="flex flex-col gap-1.5">
      <p className="min-h-6 text-[15px] text-plum-soft">
        {selected === null ? resting : <strong className="text-plum">{texts[selected]}</strong>}
      </p>
      <div
        role="slider"
        tabIndex={0}
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={last}
        aria-valuenow={current}
        aria-valuetext={texts[current]}
        onPointerDown={pick}
        onPointerMove={pick}
        onFocus={() => setSelected((value) => value ?? last)}
        onKeyDown={move}
        className="relative cursor-crosshair touch-pan-y select-none"
      >
        {children}
        {selected === null ? null : (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 min-w-0.5 bg-plum/30"
            style={{ left: `${(selected / texts.length) * 100}%`, width: `${100 / texts.length}%` }}
          />
        )}
      </div>
    </div>
  );
}
