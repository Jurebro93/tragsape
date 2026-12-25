"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { takePrivateHash } from "@/components/consent/private-hash";
import { parseClaimHash } from "@/lib/meadow";
import { checkPetStep, meadowHistoryState, openClaimDraft, readMeadowHistory, settleSentDraft, type ClaimDraft } from "@/lib/meadow-claim";

export type ClaimStep = 1 | 2 | 3;

/** Odgovor poslužitelja na poslan cvijet; `viewUrl` stiže samo kad e-mail nije otišao. */
export type ClaimResult = { number: number; dayKey: string | null; viewUrl: string | null };

/** Događaj kojim gumb izvan livade (npr. na dnu stranice) otvara obrazac za cvijet. */
export const CLAIM_EVENT = "livada:ostavi-cvijet";

/** Ako preglednik ne javi povratak kroz povijest, obrazac se zatvara sam nakon ovoliko milisekundi. */
const CLOSE_FALLBACK_MS = 500;

function pushStep(claim: 1 | 2): void {
  const current = readMeadowHistory(window.history.state);
  // Drugi korak ide samo povrh prvog, pa zatvaranje nikad ne vrati posjetitelja dalje od livade.
  if (current.claim !== claim - 1) return;
  try {
    window.history.pushState(meadowHistoryState({ full: current.full, claim }), "");
  } catch {
    // Preglednik ograničava broj zapisa; obrazac radi i bez njih, samo tipka natrag tada nema korak.
  }
}

/**
 * Obrazac za cvijet i tipka natrag. Svaki korak je jedan zapis u povijesti, pa natrag vodi iz 2. koraka u 1., a iz
 * 1. zatvara obrazac i ostavlja posjetitelja na livadi. Upisano ostaje u memoriji stranice dok se cvijet ne pošalje.
 * U povijesti stoji samo broj koraka, nikad ime.
 */
export function useClaim({ onOpen }: { onOpen: () => void }) {
  const [claim, setClaim] = useState<{ step: ClaimStep; draft: ClaimDraft; result: ClaimResult | null } | null>(null);
  // Slanje traje i kad se obrazac usred njega zatvori, pa stanje stoji ovdje: ponovno otvoren obrazac čeka isti odgovor.
  const [busy, setBusy] = useState(false);
  const step = useRef<0 | ClaimStep>(0);
  const draft = useRef<ClaimDraft | null>(null);
  const fallback = useRef(0);
  const started = useRef(false);
  const routerState = useRef<unknown>(null);

  const show = useCallback((next: 0 | ClaimStep) => {
    window.clearTimeout(fallback.current);
    step.current = next;
    setClaim((current) => {
      const shown = draft.current ?? current?.draft;
      return next === 0 || !shown ? null : { step: next, draft: shown, result: null };
    });
  }, []);

  const open = useCallback(
    (name = "") => {
      draft.current = openClaimDraft(draft.current, name, Date.now());
      onOpen();
      pushStep(1);
      show(1);
    },
    [onOpen, show],
  );

  const next = useCallback(() => {
    pushStep(2);
    show(2);
  }, [show]);

  const back = useCallback(() => {
    if (readMeadowHistory(window.history.state).claim === 2) window.history.back();
    else show(1);
  }, [show]);

  /** Zatvaranje gumbom, tipkom Escape ili dodirom sa strane: miču se i zapisi koje je obrazac dodao. */
  const close = useCallback(() => {
    if (step.current === 0) return;
    const entries = readMeadowHistory(window.history.state).claim;
    if (entries === 0) {
      show(0);
      return;
    }
    window.history.go(-entries);
    window.clearTimeout(fallback.current);
    fallback.current = window.setTimeout(() => show(0), CLOSE_FALLBACK_MS);
  }, [show]);

  /**
   * Cvijet je poslan: upisano se zaboravlja, a na zaslonu ostaje potvrda. Pokazuje se i kad je obrazac usred slanja
   * zatvoren, da se isti cvijet ne pošalje dvaput; obrazac u međuvremenu otvoren za drugog ljubimca se ne prekida.
   */
  const sent = useCallback((value: ClaimDraft, result: ClaimResult) => {
    const settled = settleSentDraft(draft.current, step.current !== 0, value);
    draft.current = settled.draft;
    if (!settled.confirm) return;
    window.clearTimeout(fallback.current);
    step.current = 3;
    setClaim({ step: 3, draft: value, result });
  }, []);

  const remember = useCallback((value: ClaimDraft) => {
    if (step.current !== 3) draft.current = value;
  }, []);

  useEffect(() => {
    const onPop = (event: PopStateEvent) => {
      const target = readMeadowHistory(event.state).claim;
      if (step.current === 3) {
        // Nakon slanja natrag ne vodi u obrazac, nego ga zatvara i preskače i njegov preostali zapis.
        show(0);
        if (target > 0) window.history.go(-target);
        return;
      }
      if (target === 0) {
        if (step.current !== 0) show(0);
        return;
      }
      draft.current ??= openClaimDraft(null, "", Date.now());
      show(target === 2 && Object.keys(checkPetStep(draft.current)).length === 0 ? 2 : 1);
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [show]);

  useEffect(() => {
    const first = !started.current;
    started.current = true;
    if (first) {
      routerState.current = window.history.state;
      // Stranica učitana na zapisu obrasca kojeg više nema (osvježavanje, povratak s cvijeta): vrati se na livadu.
      const stale = readMeadowHistory(window.history.state).claim;
      if (stale > 0) window.history.go(-stale);
    }
    // Poveznica #trag ili #trag&ime=Medo (npr. iz odgovora na komentar) odmah otvara obrazac s upisanim imenom.
    // Dio iza znaka # odmah se miče iz adrese, da ime ljubimca ne ostane u njoj.
    const read = () => {
      // Ako je mjerenje već maknulo dio iza # iz adrese, čita se ondje gdje ga je ostavilo.
      const wanted = parseClaimHash(window.location.hash) ?? parseClaimHash(takePrivateHash());
      if (!wanted) return;
      const url = window.location.pathname + window.location.search;
      if (window.history.state === null && routerState.current) {
        // Poveznica dodirnuta na već otvorenoj livadi: preglednik je sam dodao zapis, pa on postaje zapis obrasca.
        const { full } = readMeadowHistory(routerState.current);
        window.history.replaceState({ ...(routerState.current as object), ...meadowHistoryState({ full, claim: 1 }) }, "", url);
      } else {
        window.history.replaceState(window.history.state, "", url);
      }
      open(wanted.name);
    };
    read();
    const ask = () => open();
    window.addEventListener("hashchange", read);
    window.addEventListener(CLAIM_EVENT, ask);
    return () => {
      window.removeEventListener("hashchange", read);
      window.removeEventListener(CLAIM_EVENT, ask);
    };
  }, [open]);

  useEffect(() => () => window.clearTimeout(fallback.current), []);

  return { claim, busy, setBusy, open, next, back, close, sent, remember };
}
