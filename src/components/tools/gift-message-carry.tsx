"use client";

import { useEffect, useRef, useSyncExternalStore } from "react";
import { hasHandoff, takeHandoff } from "@/lib/tools/handoff";
import { gift } from "@/messages/hr/gift";

const note = "rounded-3xl bg-mint px-5 py-4 text-[15px] font-semibold leading-relaxed";

function subscribe() {
  return () => undefined;
}

/**
 * Poruka sućuti koju je posjetitelj odabrao u alatu stiže ovamo samo kroz memoriju preglednika
 * (`src/lib/tools/handoff.ts`), nikad kroz adresu. Uz obrazac za poklon upisuje se u prazno polje
 * osobne poruke i odmah zaboravlja; prije prijave samo se kaže da čeka.
 */
export function GiftMessageCarry({ waiting = false }: { waiting?: boolean }) {
  const filled = useRef<HTMLParagraphElement>(null);
  const pending = useSyncExternalStore(
    subscribe,
    () => waiting && hasHandoff("giftMessage"),
    () => false,
  );

  useEffect(() => {
    if (waiting || !hasHandoff("giftMessage")) {
      return;
    }
    const field = document.querySelector('form textarea[name="message"]');
    if (!(field instanceof HTMLTextAreaElement)) {
      return;
    }
    const message = takeHandoff("giftMessage");
    if (field.value.trim() === "") {
      field.value = message;
      // Kartica uz obrazac prati polja kroz događaj „input”.
      field.dispatchEvent(new Event("input", { bubbles: true }));
      filled.current?.removeAttribute("hidden");
    }
  }, [waiting]);

  if (waiting) {
    return pending ? <p className={note}>{gift.carried.waiting}</p> : null;
  }
  return (
    <p ref={filled} hidden role="status" className={note}>
      {gift.carried.filled}
    </p>
  );
}
