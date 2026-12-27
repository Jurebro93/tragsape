"use client";

import type { Route } from "next";
import { useRouter } from "next/navigation";
import type { FormEvent } from "react";
import { AttributedLink } from "@/components/attributed-link";
import { StartPreview } from "@/components/start/start-preview";
import { usePetName } from "@/components/start/use-pet-name";
import { Button } from "@/components/ui/button";
import { carryAttribution } from "@/lib/attribution";
import { draftPrefillHash } from "@/lib/draft-prefill";
import { start } from "@/messages/hr/start";

const t = start.home;

/**
 * Vrh naslovnice: prvo pitanje izrade. Ime putuje na /izradi iza znaka #, nikad u upitu adrese, jer
 * naslovnicu i /izradi čita mjerenje. Zato polje nema `name`: obrazac poslan prije nego što stranica
 * oživi otvori /izradi bez imena, umjesto da ga stavi u adresu.
 */
export function HomeStart() {
  const router = useRouter();
  const { input, name, setName } = usePetName();

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const typed = input.current?.value ?? "";
    router.push(`${carryAttribution("/izradi", window.location.search)}${draftPrefillHash({ name: typed })}` as Route);
  }

  return (
    <div className="mx-auto grid w-full max-w-5xl items-center gap-6 px-5 pb-10 pt-4 md:grid-cols-[1.1fr_0.9fr] md:gap-16 md:pb-14 md:pt-8">
      <div className="flex min-w-0 flex-col items-start gap-4 md:gap-6">
        <h1 id="hero-title" className="font-display text-[2.4rem] font-extrabold leading-[1.04] min-[390px]:text-[2.6rem] sm:text-6xl">
          {t.heading}
        </h1>
        <p className="max-w-lg text-lg leading-snug sm:text-xl sm:leading-relaxed">{t.intro}</p>
        <form
          action="/izradi"
          onSubmit={submit}
          className="flex w-full max-w-lg gap-2 rounded-full bg-white p-1.5 shadow-[0_14px_34px_-18px_rgba(51,36,43,0.45)] has-[input:focus-visible]:outline-3 has-[input:focus-visible]:outline-offset-2 has-[input:focus-visible]:outline-teal"
        >
          <input
            ref={input}
            type="text"
            required
            maxLength={60}
            aria-label={t.label}
            placeholder={t.placeholder}
            autoComplete="off"
            onChange={(event) => setName(event.target.value)}
            className="min-w-0 flex-1 rounded-full bg-transparent pl-4 text-xl text-plum outline-none placeholder:text-plum-soft sm:pl-5"
          />
          <Button type="submit" className="shrink-0">
            {t.submit}
          </Button>
        </form>
        <div className="flex flex-col items-start">
          <p className="text-[15px] leading-snug text-plum-soft">{t.note}</p>
          <AttributedLink
            href="/livada#trag"
            className="inline-flex min-h-11 items-center text-[15px] font-bold text-teal-deep underline underline-offset-4 sm:text-base"
          >
            {t.flower}
          </AttributedLink>
        </div>
      </div>
      <StartPreview name={name} />
    </div>
  );
}
