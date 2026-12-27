"use client";

import { useLayoutEffect, useRef, useState } from "react";

/**
 * Ime koje je posjetitelj upisao, za pregled uz polje. Polje ostaje nekontrolirano: što je upisano prije
 * nego što stranica oživi ne smije nestati, a Next posjećenu stranicu čuva skrivenu, pa se pri svakom
 * prikazu čita ono što stvarno piše u polju. `carried` je ime koje je donijela druga stranica.
 */
export function usePetName(carried?: () => string | null) {
  const input = useRef<HTMLInputElement>(null);
  const [name, setName] = useState("");
  const read = useRef(carried);
  useLayoutEffect(() => {
    const field = input.current;
    if (!field) return;
    const brought = read.current?.();
    if (brought) field.value = brought;
    setName(field.value);
  }, []);
  return { input, name, setName };
}
