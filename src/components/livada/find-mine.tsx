"use client";

import { useEffect, useRef, useState } from "react";
import { ButtonLink } from "@/components/ui/button";
import { meadow } from "@/messages/hr/meadow";
import { rememberMine } from "./mine";

const t = meadow.mine;

/**
 * Poveznica „Pogledaj svoj cvijet” iz e-maila. Ključ prepoznavanja stoji iza znaka #: odmah se miče iz adrese,
 * poslužitelj ga zamijeni za broj cvijeta, preglednik zapamti cvijet kao svoj i prijeđe na čistu adresu livade.
 * Tako „Moj cvijet” radi i kad je trag ostavljen u Facebookovom pregledniku, a e-mail otvoren u drugom.
 */
export function FindMine() {
  const [failed, setFailed] = useState(false);

  // Ključ se čita i miče iz adrese točno jednom, i kad React u razvoju pokrene učinak dvaput.
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const key = new URLSearchParams(window.location.hash.replace(/^#/, "")).get("k") ?? "";
    window.history.replaceState(window.history.state, "", window.location.pathname);
    fetch("/api/livada/moj", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ key }),
    })
      .then((response) => (response.ok ? response.json() : Promise.reject(new Error(String(response.status)))))
      .then((data: { number?: number }) => {
        if (typeof data.number !== "number") throw new Error("bez broja");
        rememberMine(data.number);
        window.location.replace(`/livada?trag=${data.number}`);
      })
      .catch(() => setFailed(true));
  }, []);

  if (failed) {
    return (
      <>
        <p role="status" className="rounded-3xl bg-butter px-5 py-4 font-medium">
          {t.failed}
        </p>
        <ButtonLink href="/livada" variant="quiet">
          {t.back}
        </ButtonLink>
      </>
    );
  }
  return (
    <p role="status" className="text-lg leading-relaxed">
      {t.body}
    </p>
  );
}
