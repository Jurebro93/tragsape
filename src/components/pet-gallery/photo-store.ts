"use client";

import { useCallback, useSyncExternalStore } from "react";
import type { GalleryPhoto, GalleryReaction, ReactionCounts } from "@/lib/pet-gallery";
import { parseMarked, withMarked } from "./gallery-logic";

/**
 * Što je posjetitelj na ovom uređaju označio (ostaje u pregledniku) i najnoviji brojevi uz fotografije (samo dok je
 * stranica otvorena). Zajedničko je popisu i stranici fotografije: tko reagira ili komentira na jednoj, vidi isto i
 * na drugoj kad se vrati. Posjetitelj se nigdje ne prepoznaje; bez pohrane oznake vrijede do zatvaranja stranice.
 */

const KEY = "ts-galerija-reakcije";

type Live = { reactions?: ReactionCounts; comments?: number };

const live = new Map<number, Live>();
const listeners = new Set<() => void>();
/** Kopija zapisa kad pohrana nije dostupna (privatni prozor). */
let memory: string | null = null;

function notify(): void {
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  window.addEventListener("storage", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}

function readRaw(): string | null {
  try {
    return window.localStorage.getItem(KEY) ?? memory;
  } catch {
    return memory;
  }
}

export function markReaction(no: number, kind: GalleryReaction, on: boolean): void {
  memory = JSON.stringify(withMarked(parseMarked(readRaw()), no, kind, on));
  try {
    window.localStorage.setItem(KEY, memory);
  } catch {
    // Bez pohrane oznaka vrijedi dok je stranica otvorena.
  }
  notify();
}

export function setLive(no: number, change: Live): void {
  live.set(no, { ...live.get(no), ...change });
  notify();
}

/** Oznake uz jednu fotografiju, spojene u niz znakova da se usporedba ne mijenja bez razloga. */
export function useMarked(no: number): readonly string[] {
  const marked = useSyncExternalStore(
    subscribe,
    useCallback(() => (parseMarked(readRaw())[no] ?? []).join(","), [no]),
    () => "",
  );
  return marked === "" ? [] : marked.split(",");
}

export function useLive(photo: Pick<GalleryPhoto, "no" | "reactions" | "comments">): { reactions: ReactionCounts; comments: number } {
  const current = useSyncExternalStore(
    subscribe,
    useCallback(() => live.get(photo.no), [photo.no]),
    () => undefined,
  );
  return { reactions: current?.reactions ?? photo.reactions, comments: current?.comments ?? photo.comments };
}
