"use client";

import { useActionState, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import type { BasicsState } from "@/app/izradi/actions";
import { takePrivateHash } from "@/components/consent/private-hash";
import { trackEvent } from "@/components/consent/track-event";
import { StartPreview } from "@/components/start/start-preview";
import { usePetName } from "@/components/start/use-pet-name";
import { Button } from "@/components/ui/button";
import { Field, fieldErrorId, Input, invalidProps, Select } from "@/components/ui/field";
import { AttributionFields } from "@/components/wizard/attribution-fields";
import { catchFailure } from "@/lib/action-failure";
import { cn } from "@/lib/cn";
import { readDraftPrefill, type DraftPrefill } from "@/lib/draft-prefill";
import { keepValues } from "@/lib/keep-values";
import { isCommonSpecies, OTHER_SPECIES, SPECIES } from "@/lib/species";
import { fill } from "@/lib/text";
import { start } from "@/messages/hr/start";
import { wizard } from "@/messages/hr/wizard";

/** Zahtjev nije stigao do poslužitelja: polja ostaju kakva jesu (`keepValues`), uz poruku. */
function unsent(): BasicsState {
  return { errors: { form: wizard.pet.submitFailed } };
}

const choices = [...SPECIES.filter((item) => isCommonSpecies(item.key)), { key: OTHER_SPECIES, label: start.otherSpecies }];
const otherChoices = SPECIES.filter((item) => !isCommonSpecies(item.key));

/**
 * Početak izrade: samo ime i vrsta. Pasmina, spol i datumi dodaju se u sljedećem koraku (redizajn, odluka
 * vlasnika 27. 12. 2026.). Ime i vrsta s naslovnice i Livade stižu iza znaka # (`readDraftPrefill`).
 * `drafts` su započeti nacrti ovog posjetitelja, koje stranica učitava s poslužitelja.
 */
export function StartForm({
  action,
  drafts,
}: {
  action: (state: BasicsState, formData: FormData) => Promise<BasicsState>;
  drafts: ReactNode;
}) {
  const form = useRef<HTMLFormElement>(null);
  const source = useRef<HTMLInputElement>(null);
  const carried = useRef<DraftPrefill | null>(null);
  // Dio iza # s imenom ljubimca uzima se kroz `takePrivateHash`: isti modul ga miče iz adrese i prije
  // svakog slanja mjerenju, pa ne ovisi o tome hoće li se prvo izvršiti ovaj obrazac ili mjerenje.
  const { input, name, setName } = usePetName(() => {
    carried.current = readDraftPrefill(takePrivateHash());
    return carried.current?.name ?? null;
  });
  const [species, setSpecies] = useState<string>("");
  const [other, setOther] = useState<string>(OTHER_SPECIES);
  const [arrival, setArrival] = useState<"new" | "named" | "known">("new");
  /** Događaj početka izrade ide jednom po prikazu stranice, i kad se slanje ponavlja nakon greške. */
  const startTracked = useRef(false);
  useLayoutEffect(() => {
    startTracked.current = false;
    // Vrsta dodirnuta prije nego što stranica oživi: bez ovoga bi je prvo iscrtavanje odznačilo.
    const touched = form.current?.elements.namedItem("species");
    if (touched instanceof RadioNodeList && touched.value !== "") setSpecies(touched.value);
    const prefill = carried.current;
    carried.current = null;
    if (!prefill) return;
    if (prefill.name !== "" || prefill.species !== "") {
      // Drugi ljubimac: vrsta odabrana za prethodnog ne smije ostati.
      const common = prefill.species === "" || isCommonSpecies(prefill.species);
      const next = common ? prefill.species : OTHER_SPECIES;
      if (touched instanceof RadioNodeList) {
        // I u samom polju: inače bi ga sljedeće izvođenje ovog efekta pročitalo kao posjetiteljev odabir.
        for (const radio of touched) if (radio instanceof HTMLInputElement) radio.checked = radio.value === next;
      }
      setSpecies(next);
      setOther(common ? OTHER_SPECIES : prefill.species);
    }
    if (prefill.name !== "") setArrival(prefill.species === "" ? "named" : "known");
    if (source.current && prefill.source !== "") source.current.value = prefill.source;
  }, []);

  const [state, formAction, pending] = useActionState(catchFailure(action, unsent), { errors: {} });
  // Gumb za slanje je na mobitelu niže od polja, pa greška vodi ravno na svoje polje.
  useEffect(() => {
    const invalid = (["name", "species"] as const).find((key) => state.errors[key]);
    if (!invalid) return;
    // Kroz obrazac, a ne kroz `id`: Next posjećene stranice drži skrivene u istom dokumentu.
    const field = form.current?.elements.namedItem(invalid);
    const target = field instanceof RadioNodeList ? field[0] : field;
    if (target instanceof HTMLElement) target.focus();
  }, [state.errors]);

  /** Što je zadnje poslano: greška uz polje stoji samo dok u polju piše ono što je odbijeno. */
  const [submitted, setSubmitted] = useState<{ name: string; species: string } | null>(null);
  const nameError = submitted === null || submitted.name === name ? state.errors.name : undefined;
  const speciesError = submitted === null || submitted.species === species ? state.errors.species : undefined;

  const text = arrival === "new" ? wizard.pet : start[arrival];
  function choose(key: string) {
    setSpecies(key);
    if (key === OTHER_SPECIES) {
      // Popis ostalih vrsta gurne gumb niže, na malom zaslonu i ispod obavijesti o kolačićima.
      requestAnimationFrame(() => form.current?.querySelector('button[type="submit"]')?.scrollIntoView({ block: "nearest", behavior: "smooth" }));
    }
  }

  return (
    <div className="mx-auto grid w-full max-w-5xl items-start gap-7 px-5 pb-10 pt-3 md:grid-cols-[1.1fr_0.9fr] md:gap-16 md:pb-14 md:pt-6 max-md:[@media(max-height:660px)]:pt-0">
      {/* Na niskom zaslonu je sve zbijenije, da gumb ostane iznad obavijesti o kolačićima. */}
      <div className="flex min-w-0 flex-col gap-4 md:gap-5 max-md:[@media(max-height:660px)]:gap-2.5">
        <div className="flex items-center gap-2">
          {wizard.steps.map((label, index) => (
            <span key={label} aria-hidden="true" className={cn("h-1.5 flex-1 rounded-full", index === 0 ? "bg-terracotta" : "bg-vanilla")} />
          ))}
          <p className="pl-1 text-sm font-bold">{fill(wizard.stepOf, { n: 1 })}</p>
        </div>
        <div className="flex flex-col gap-2 md:gap-3">
          <h1 className="font-display text-[2.2rem] font-extrabold leading-[1.05] min-[390px]:text-[2.35rem] sm:text-5xl max-md:[@media(max-height:660px)]:text-[1.95rem]">{text.heading}</h1>
          <p className="max-w-lg text-[17px] leading-snug sm:text-lg max-md:[@media(max-height:660px)]:text-base max-md:[@media(max-height:660px)]:leading-snug">
            {/* „E-mail” se ne prelama na spojnici. */}
            {text.intro.split(/(e-mail)/i).map((part, index) => (index % 2 === 1 ? <span key={index} className="whitespace-nowrap">{part}</span> : part))}
          </p>
        </div>
        {drafts}
        <form
          ref={form}
          action={formAction}
          onSubmit={(event) => {
            // Javlja se dok je posjetitelj još na /izradi; nakon slanja prelazi u nacrt, gdje se ništa ne mjeri.
            const typed = input.current?.value ?? "";
            if (!startTracked.current && typed.trim() !== "" && event.currentTarget.checkValidity()) {
              startTracked.current = true;
              trackEvent("startMemorial");
            }
            setSubmitted({ name: typed, species });
            keepValues(formAction)(event);
          }}
          className="flex flex-col gap-4 max-md:[@media(max-height:660px)]:gap-2.5"
        >
          <AttributionFields />
          {/* Izvor iz dijela adrese iza #. Stoji nakon polja iz upita adrese, pa oznaka iz upita ima prednost. */}
          <input ref={source} type="hidden" name="iz" />
          <Field label={wizard.pet.name} htmlFor="name" error={nameError}>
            <Input
              ref={input}
              id="name"
              name="name"
              required
              maxLength={60}
              placeholder={wizard.pet.namePlaceholder}
              autoComplete="off"
              onChange={(event) => setName(event.target.value)}
              className="text-lg"
              {...invalidProps("name", nameError)}
            />
          </Field>
          <fieldset className="flex flex-col gap-1.5" aria-describedby={speciesError ? fieldErrorId("species") : undefined}>
            <legend className="mb-1.5 text-[15px] font-bold">{wizard.pet.species}</legend>
            <div className="flex flex-wrap gap-1 min-[375px]:gap-1.5 sm:gap-2">
              {choices.map((item, index) => (
                <label key={item.key} className="relative min-[375px]:flex-auto sm:flex-none">
                  <input
                    id={index === 0 ? "species" : undefined}
                    type="radio"
                    name="species"
                    value={item.key}
                    required
                    checked={species === item.key}
                    onChange={() => choose(item.key)}
                    className="peer absolute inset-0 size-full cursor-pointer opacity-0"
                  />
                  <span
                    className={cn(
                      "flex min-h-12 items-center justify-center rounded-full border-2 bg-white px-2 text-[15px] font-bold sm:px-5 sm:text-base",
                      "peer-checked:border-plum peer-checked:bg-plum peer-checked:text-white peer-focus-visible:outline-3 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-teal",
                      // Visoki kontrast sustava briše boje, pa odabrana vrsta tamo uzima boje odabira.
                      "peer-checked:forced-colors:bg-[Highlight] peer-checked:forced-colors:text-[HighlightText] peer-checked:forced-colors:forced-color-adjust-none",
                      speciesError ? "border-danger" : "border-white",
                    )}
                  >
                    {item.label}
                  </span>
                </label>
              ))}
            </div>
            {speciesError ? (
              <p id={fieldErrorId("species")} className="text-sm font-medium text-danger" role="alert">
                {speciesError}
              </p>
            ) : null}
          </fieldset>
          {species === OTHER_SPECIES ? (
            <Field label={start.otherSpeciesLabel} htmlFor="species_other">
              <Select id="species_other" name="species_other" value={other} onChange={(event) => setOther(event.target.value)}>
                {otherChoices.map((item) => (
                  <option key={item.key} value={item.key}>
                    {item.label}
                  </option>
                ))}
              </Select>
            </Field>
          ) : null}
          {state.errors.form ? (
            <p className="rounded-2xl bg-white px-4 py-3 font-medium" role="alert">
              {state.errors.form}
            </p>
          ) : null}
          <Button type="submit" disabled={pending} className="mt-1">
            {pending ? wizard.pet.submitting : start.submit}
          </Button>
          <p className="-mt-1 text-[15px] leading-snug text-plum-soft">{start.later}</p>
        </form>
      </div>
      <StartPreview name={name} />
    </div>
  );
}
