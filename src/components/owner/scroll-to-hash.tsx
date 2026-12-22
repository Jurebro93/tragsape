"use client";

import { useEffect } from "react";

/**
 * Dovodi do dijela stranice iz adrese (`#poruke`). Sadržaj stiže tek nakon provjere prijave, pa ga u
 * trenutku prelaska još nema i preglednik bi ostao na podnožju. Stoji unutar tog sadržaja.
 */
export function ScrollToHash({ id }: { id: string }) {
  useEffect(() => {
    if (window.location.hash === `#${id}`) {
      document.getElementById(id)?.scrollIntoView();
    }
  }, [id]);
  return null;
}
