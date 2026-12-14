"use client";

import type { Route } from "next";
import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import { cn } from "@/lib/cn";

export type AttentionLink = { href: string; label: string };

/** Padajući popis obavijesti. Zatvara se klikom na poveznicu, izvan popisa ili tipkom Esc. */
export function AttentionMenu({
  label,
  count,
  countLabel,
  action,
  recent,
  texts,
}: {
  label: string;
  /** null kad se obavijesti nisu mogle učitati. */
  count: number | null;
  countLabel?: string;
  action: AttentionLink[];
  recent: AttentionLink[];
  texts: { actionTitle: string; recentTitle: string; none: string };
}) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    function onPointer(event: PointerEvent) {
      if (root.current && !root.current.contains(event.target as Node)) setOpen(false);
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const list = (title: string, items: AttentionLink[], tone: "warn" | "info") =>
    items.length === 0 ? null : (
      <div className="flex flex-col gap-1">
        <p className="px-2 text-[13px] font-bold uppercase tracking-[0.06em] text-plum-soft">{title}</p>
        <ul className="flex flex-col">
          {items.map((item) => (
            <li key={`${item.href}-${item.label}`}>
              <Link
                href={item.href as Route}
                onClick={() => setOpen(false)}
                className={cn(
                  "flex min-h-11 items-center rounded-2xl px-3 font-semibold text-plum no-underline",
                  tone === "warn" ? "hover:bg-sun" : "hover:bg-mint",
                )}
              >
                {item.label}
              </Link>
            </li>
          ))}
        </ul>
      </div>
    );

  return (
    <div ref={root} className="relative">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        aria-controls={`${id}-popis`}
        className={cn(
          "inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full px-3 text-[15px] font-bold",
          count ? "bg-sun text-plum" : "text-plum hover:bg-butter",
        )}
      >
        {label}
        {count ? (
          <span className="inline-flex min-w-6 items-center justify-center rounded-full bg-terracotta px-1.5 text-[13px] text-white">
            {count}
            {countLabel ? <span className="sr-only">: {countLabel}</span> : null}
          </span>
        ) : null}
      </button>
      {open ? (
        <div
          id={`${id}-popis`}
          className="fixed inset-x-4 top-20 z-30 flex flex-col gap-3 rounded-3xl border-2 border-line bg-white p-3 shadow-lg sm:absolute sm:inset-x-auto sm:right-0 sm:top-full sm:mt-2 sm:w-[22rem]"
        >
          {action.length === 0 && recent.length === 0 ? <p className="px-2 py-1 text-plum-soft">{texts.none}</p> : null}
          {list(texts.actionTitle, action, "warn")}
          {list(texts.recentTitle, recent, "info")}
        </div>
      ) : null}
    </div>
  );
}
