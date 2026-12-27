"use client";

import { useActionState, useEffect, useRef } from "react";
import { catchFailure } from "@/lib/action-failure";
import { keepValues } from "@/lib/keep-values";
import type { BasicsState } from "@/app/izradi/actions";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field, fieldErrorId, Input, invalidProps, Select } from "@/components/ui/field";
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

/** Osnovni podaci o ljubimcu, za uređivanje. Novi nacrt počinje kraćim obrascem (`StartForm`). */
export function PetBasicsForm({
  action,
  initial,
}: {
  action: (state: BasicsState, formData: FormData) => Promise<BasicsState>;
  initial: BasicsInitial;
}) {
  const form = useRef<HTMLFormElement>(null);
  const [state, formAction, pending] = useActionState(catchFailure(action, unsent), { errors: {} });
  // Gumb za slanje je na mobitelu ispod prvog zaslona, pa greška vodi ravno na svoje polje.
  useEffect(() => {
    const invalid = (["name", "species", "breed", "birth", "death"] as const).find((key) => state.errors[key]);
    if (!invalid) return;
    const field = form.current?.elements.namedItem(invalid === "birth" || invalid === "death" ? `${invalid}_day` : invalid);
    if (field instanceof HTMLElement) field.focus();
  }, [state.errors]);
  return (
    <form
      ref={form}
      action={formAction}
      onSubmit={keepValues(formAction)}
      className="flex flex-col gap-5"
    >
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
      </Card>
      <Card className="flex flex-col gap-5">
        <DateFields prefix="birth" legend={wizard.pet.birth} initial={initial.birth} error={state.errors.birth} />
        <DateFields prefix="death" legend={wizard.pet.death} initial={initial.death} error={state.errors.death} />
        <p className="text-sm text-plum-soft">{wizard.pet.dateHint}</p>
      </Card>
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
