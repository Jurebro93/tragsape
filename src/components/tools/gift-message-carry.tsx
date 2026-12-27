"use client";

import { useEffect, useRef } from "react";
import { hasHandoff, takeHandoff } from "@/lib/tools/handoff";
import { gift } from "@/messages/hr/gift";

/**
 * Poruka sućuti koju je posjetitelj odabrao u alatu stiže ovamo samo kroz memoriju preglednika
 * (`src/lib/tools/handoff.ts`), nikad kroz adresu. Upisuje se u prazno polje osobne poruke i odmah
 * zaboravlja.
 */
export function GiftMessageCarry() {
  const filled = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    if (!hasHandoff("giftMessage")) {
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
  }, []);

  return (
    <p ref={filled} hidden role="status" className="rounded-3xl bg-mint px-5 py-4 text-[15px] font-semibold leading-relaxed">
      {gift.carried.filled}
    </p>
  );
}
