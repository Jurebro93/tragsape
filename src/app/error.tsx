"use client"; // Granica greške mora biti klijentska komponenta.

import Link from "next/link";
import { useEffect } from "react";
import { LogoMark, PawTrail } from "@/components/icons";
import { Button, buttonClass } from "@/components/ui/button";
import { CONTACT_EMAIL } from "@/lib/contact";
import { fill } from "@/lib/text";
import { common } from "@/messages/hr/common";

/**
 * Neočekivana greška u bilo kojoj stranici. Zaglavlje i podnožje stranice se ovdje ne koriste: i ona
 * su mogla biti uzrok, a ova stranica mora raditi i kad ostatak ne radi. Pojedinosti greške se ne
 * prikazuju posjetitelju; u zapis preglednika ide ono što Next proslijedi (u produkciji samo oznaka).
 */
export default function ErrorPage({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <main className="mx-auto flex w-full max-w-xl flex-1 flex-col items-start gap-5 px-5 pb-16 pt-6">
      <Link href="/" className="inline-flex min-h-11 items-center gap-2 text-plum no-underline">
        <LogoMark size={28} className="text-terracotta" />
        <span className="font-display text-xl font-extrabold tracking-tight">{common.brand}</span>
      </Link>
      <PawTrail className="mt-4 h-auto w-40 text-sun" />
      <h1 className="text-4xl font-extrabold">{common.errors.crashTitle}</h1>
      <p className="text-lg leading-relaxed text-plum-soft">{fill(common.errors.crashBody, { email: CONTACT_EMAIL })}</p>
      <div className="flex w-full flex-col gap-3 sm:w-auto sm:flex-row">
        <Button onClick={() => retry()}>{common.errors.retry}</Button>
        <Link href="/" className={buttonClass("secondary")}>
          {common.nav.home}
        </Link>
      </div>
    </main>
  );
}
