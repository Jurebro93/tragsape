"use client";

import { useActionState, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { takePrivateHash } from "@/components/consent/private-hash";
import { trackEvent } from "@/components/consent/track-event";
import { catchFailure } from "@/lib/action-failure";
import { keepValues } from "@/lib/keep-values";
import type { BasicsState } from "@/app/izradi/actions";
import { AttributionFields } from "@/components/wizard/attribution-fields";
import { ArrowRightIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field, fieldErrorId, Input, invalidProps, Select } from "@/components/ui/field";
import { readDraftPrefill } from "@/lib/draft-prefill";
import { SPECIES } from "@/lib/species";
import type { DateParts } from "@/lib/validation";
import { wizard } from "@/messages/hr/wizard";

export type BasicsInitial = {
  name: string;
  species: string;
  breed: string;
  sex: string;
  birth: Required<DateParts>;
  death: Required<DateParts>;
};

const empty: BasicsInitial = {
  name: "",
  species: "",
  breed: "",
  sex: "",
  birth: { day: "", month: "", year: "" },
  death: { day: "", month: "", year: "" },
};

function DateFields({
  prefix,
  legend,
  initial,
  error,
}: {
  prefix: "birth" | "death";
  legend: string;
  initial: Required<DateParts>;
  error?: string;
}) {
  return (
    <fieldset className="flex flex-col gap-1.5" aria-describedby={error ? fieldErrorId(prefix) : undefined}>
      <legend className="mb-1.5 text-[15px] font-bold">
        {legend}
        <span className="font-normal text-plum-soft"> {wizard.pet.optional}</span>
      </legend>
      <div className="grid grid-cols-[4.5rem_1fr_5.5rem] gap-2">
        <Input
          name={`${prefix}_day`}
          aria-label={`${legend}: ${wizard.pet.day}`}
          placeholder={wizard.pet.day}
          inputMode="numeric"
          maxLength={2}
          defaultValue={initial.day}
        />
        <Select name={`${prefix}_month`} aria-label={`${legend}: ${wizard.pet.month}`} defaultValue={initial.month}>
          <option value="">{wizard.pet.monthNone}</option>
          {wizard.months.map((month, index) => (
            <option key={month} value={index + 1}>
              {month}
            </option>
          ))}
        </Select>
        <Input
          name={`${prefix}_year`}
          aria-label={`${legend}: ${wizard.pet.year}`}
          placeholder={wizard.pet.year}
          inputMode="numeric"
          maxLength={4}
          defaultValue={initial.year}
        />
      </div>
      {error ? (
        <p id={fieldErrorId(prefix)} className="text-sm font-medium text-danger" role="alert">
          {error}
        </p>
      ) : null}
    </fieldset>
  );
}

/** Zahtjev nije stigao do poslužitelja: polja ostaju kakva jesu (`keepValues`), uz poruku. */
function unsent(): BasicsState {
  return { errors: { form: wizard.pet.submitFailed } };
}

/**
 * Prvi korak: osnovni podaci o ljubimcu. Ista forma služi novom nacrtu i kasnijem uređivanju.
 * Novi nacrt (`compact`) traži samo ime i vrstu; pasmina, spol i datumi su sklopljeni i neobavezni,
 * a šalju se istim obrascem, pa ih poslužitelj sprema jednako kao prije.
 */
export function PetBasicsForm({
  action,
  initial = empty,
  withAttribution = false,
  trackStart = false,
  compact = false,
  prefillFromHash = false,
}: {
  action: (state: BasicsState, formData: FormData) => Promise<BasicsState>;
  initial?: BasicsInitial;
  /** Samo za novi nacrt: uz obrazac se šalje izvor posjeta iz adrese. */
  withAttribution?: boolean;
  /** Samo na /izradi: uz privolu se Pixelu i GA4 javlja da je izrada započeta, bez ikakvih podataka. */
  trackStart?: boolean;
  /** Samo na /izradi: neobavezna polja stoje sklopljena ispod imena i vrste. */
  compact?: boolean;
  /** Samo na /izradi: ime, vrsta i izvor čitaju se iz dijela adrese iza znaka # (`readDraftPrefill`). */
  prefillFromHash?: boolean;
}) {
  const form = useRef<HTMLFormElement>(null);
  const source = useRef<HTMLInputElement>(null);
  // Dio iza # s imenom ljubimca uzima se kroz `takePrivateHash`: isti modul ga miče iz adrese i prije
  // svakog slanja mjerenju, pa ne ovisi o tome hoće li se prvo izvršiti ovaj obrazac ili mjerenje.
  useLayoutEffect(() => {
    if (!prefillFromHash) {
      return;
    }
    const prefill = readDraftPrefill(takePrivateHash());
    if (!prefill) {
      return;
    }
    const name = form.current?.elements.namedItem("name");
    if (name instanceof HTMLInputElement && name.value === "" && prefill.name !== "") {
      name.value = prefill.name;
    }
    const species = form.current?.elements.namedItem("species");
    if (species instanceof HTMLSelectElement && species.value === "" && prefill.species !== "") {
      species.value = prefill.species;
    }
    if (source.current && prefill.source !== "") {
      source.current.value = prefill.source;
    }
  }, [prefillFromHash]);
  const [state, formAction, pending] = useActionState(catchFailure(action, unsent), { errors: {} });
  const detailsError = Boolean(state.errors.breed || state.errors.birth || state.errors.death);
  // Sklopljeni dio otvara se sam kad poslužitelj vrati grešku u njemu, a zatvara ga samo posjetitelj:
  // kad greška nakon sljedećeg slanja nestane, polja ostaju otvorena.
  const [moreOpen, setMoreOpen] = useState(false);
  const [seenErrors, setSeenErrors] = useState(state.errors);
  if (seenErrors !== state.errors) {
    setSeenErrors(state.errors);
    if (detailsError) {
      setMoreOpen(true);
    }
  }
  // Gumb za slanje je na mobitelu ispod prvog zaslona, pa greška vodi ravno na svoje polje.
  useEffect(() => {
    const invalid = (["name", "species", "breed", "birth", "death"] as const).find((key) => state.errors[key]);
    if (!invalid) return;
    const field = form.current?.elements.namedItem(invalid === "birth" || invalid === "death" ? `${invalid}_day` : invalid);
    if (field instanceof HTMLElement) field.focus();
  }, [state.errors]);
  const breedAndSex: ReactNode = (
    <>
      <Field label={wizard.pet.breed} htmlFor="breed" optional error={state.errors.breed}>
        <Input
          id="breed"
          name="breed"
          maxLength={80}
          defaultValue={initial.breed}
          placeholder={wizard.pet.breedPlaceholder}
          autoComplete="off"
          {...invalidProps("breed", state.errors.breed)}
        />
      </Field>
      <Field label={wizard.pet.sex} htmlFor="sex" optional>
        <Select id="sex" name="sex" defaultValue={initial.sex}>
          <option value="">{wizard.pet.sexNone}</option>
          <option value="m">{wizard.pet.male}</option>
          <option value="z">{wizard.pet.female}</option>
        </Select>
      </Field>
    </>
  );
  const dates: ReactNode = (
    <>
      <DateFields prefix="birth" legend={wizard.pet.birth} initial={initial.birth} error={state.errors.birth} />
      <DateFields prefix="death" legend={wizard.pet.death} initial={initial.death} error={state.errors.death} />
      <p className="text-sm text-plum-soft">{wizard.pet.dateHint}</p>
    </>
  );
  return (
    <form
      ref={form}
      action={formAction}
      onSubmit={(event) => {
        // Javlja se dok je posjetitelj još na /izradi; nakon slanja prelazi u nacrt, gdje se ništa ne mjeri.
        if (trackStart && event.currentTarget.checkValidity()) trackEvent("startMemorial");
        keepValues(formAction)(event);
      }}
      className="flex flex-col gap-5"
    >
      {withAttribution ? <AttributionFields /> : null}
      {/* Izvor iz dijela adrese iza #. Stoji nakon polja iz upita adrese, pa oznaka iz upita ima prednost. */}
      {prefillFromHash ? <input ref={source} type="hidden" name="iz" /> : null}
      <Card className="flex flex-col gap-5">
        <Field label={wizard.pet.name} htmlFor="name" error={state.errors.name}>
          <Input
            id="name"
            name="name"
            required
            maxLength={60}
            defaultValue={initial.name}
            placeholder={wizard.pet.namePlaceholder}
            autoComplete="off"
            {...invalidProps("name", state.errors.name)}
          />
        </Field>
        <Field label={wizard.pet.species} htmlFor="species" error={state.errors.species}>
          <Select id="species" name="species" required defaultValue={initial.species} {...invalidProps("species", state.errors.species)}>
            <option value="" disabled>
              {wizard.pet.speciesPlaceholder}
            </option>
            {SPECIES.map((item) => (
              <option key={item.key} value={item.key}>
                {item.label}
              </option>
            ))}
          </Select>
        </Field>
        {compact ? null : breedAndSex}
      </Card>
      {compact ? (
        <Card className="flex flex-col">
          <details open={moreOpen} onToggle={(event) => setMoreOpen(event.currentTarget.open)} className="group">
            <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 font-bold [&::-webkit-details-marker]:hidden">
              <span>{wizard.pet.more}</span>
              <ArrowRightIcon size={18} className="shrink-0 text-teal transition-transform group-open:rotate-90" />
            </summary>
            <div className="flex flex-col gap-5 pt-3">
              <p className="text-sm text-plum-soft">{wizard.pet.moreHint}</p>
              {breedAndSex}
              {dates}
            </div>
          </details>
        </Card>
      ) : (
        <Card className="flex flex-col gap-5">{dates}</Card>
      )}
      {state.errors.form ? (
        <p className="rounded-2xl bg-butter px-4 py-3 font-medium" role="alert">
          {state.errors.form}
        </p>
      ) : null}
      <Button type="submit" disabled={pending}>
        {pending ? wizard.pet.submitting : wizard.pet.submit}
      </Button>
    </form>
  );
}
