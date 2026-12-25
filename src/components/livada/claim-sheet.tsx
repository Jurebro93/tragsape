"use client";

import { useEffect, useLayoutEffect, useRef, useState, type FormEvent, type PointerEvent, type ReactNode } from "react";
import { trackEvent } from "@/components/consent/track-event";
import { ShareSheet } from "@/components/share-sheet";
import { cn } from "@/lib/cn";
import { MEADOW_PETALS, MEADOW_SPECIES, daysInRememberMonth, memorialStartHref } from "@/lib/meadow";
import { checkEmailStep, checkPetStep, serverClaimErrors, type ClaimDraft, type ClaimErrors, type ClaimField } from "@/lib/meadow-claim";
import { fill } from "@/lib/text";
import { meadow } from "@/messages/hr/meadow";
import { share } from "@/messages/hr/share";
import { FlowerMark } from "./flower-mark";
import { rememberMine } from "./mine";
import type { ClaimResult, ClaimStep } from "./use-claim";

const t = meadow.claim;

const quiet = "min-h-11 cursor-pointer px-2 font-semibold text-plum-soft underline underline-offset-4 hover:text-plum";
const primary =
  "flex min-h-13 cursor-pointer items-center justify-center rounded-full bg-terracotta px-6 text-center text-[16px] font-bold text-white no-underline hover:bg-terracotta-deep aria-disabled:cursor-wait aria-disabled:opacity-60";
const secondary =
  "flex min-h-12 cursor-pointer items-center justify-center rounded-full border-2 border-teal bg-white px-5 text-center font-bold text-teal-deep no-underline hover:bg-mint";
const control = "rounded-2xl border-2 bg-white text-[16px] font-medium text-plum";
const field = `${control} w-full px-4 placeholder:font-normal placeholder:text-plum-soft`;
const border = (invalid: boolean) => (invalid ? "border-danger" : "border-line");

function FieldError({ id, children }: { id: string; children: ReactNode }) {
  return (
    <p id={id} role="alert" className="text-[14px] font-semibold text-danger">
      {children}
    </p>
  );
}

function CheckRow({
  checked,
  onChange,
  invalid = false,
  required = false,
  describedBy,
  inputRef,
  children,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  invalid?: boolean;
  required?: boolean;
  describedBy?: string;
  inputRef?: React.Ref<HTMLInputElement>;
  children: ReactNode;
}) {
  return (
    <label className="flex min-h-11 cursor-pointer items-start gap-3 py-1.5 text-[15px] leading-snug">
      <input
        ref={inputRef}
        type="checkbox"
        checked={checked}
        required={required}
        aria-invalid={invalid || undefined}
        aria-describedby={describedBy}
        onChange={(event) => onChange(event.target.checked)}
        className={cn("size-6 shrink-0 cursor-pointer accent-terracotta", invalid && "outline-2 outline-offset-2 outline-danger")}
      />
      <span>{children}</span>
    </label>
  );
}

/**
 * Obrazac za cvijet u izvornom prozoru (`dialog`): preglednik ga crta iznad svega, pa ga ne prekriva ni obavijest o
 * kolačićima ni livada preko cijelog zaslona, a tipka Tab ostaje u njemu. Gumbi stoje pri dnu i kad se sadržaj pomiče.
 * Korake i tipku natrag vodi `useClaim`; ovdje se samo upisuje i šalje.
 */
export function ClaimSheet({
  step,
  initial,
  result: sent,
  busy,
  onBusy,
  onDraft,
  onNext,
  onBack,
  onSent,
  onClose,
}: {
  step: ClaimStep;
  /** Upisano pri otvaranju; u 3. koraku ono što je poslano. */
  initial: ClaimDraft;
  result: ClaimResult | null;
  busy: boolean;
  onBusy: (busy: boolean) => void;
  onDraft: (draft: ClaimDraft) => void;
  onNext: () => void;
  onBack: () => void;
  onSent: (draft: ClaimDraft, result: ClaimResult) => void;
  onClose: () => void;
}) {
  const [typed, setDraft] = useState(initial);
  const draft = step === 3 ? initial : typed;
  const [errors, setErrors] = useState<ClaimErrors>({});
  const [extras, setExtras] = useState(initial.newsletter || initial.anniversary);
  const dialog = useRef<HTMLDialogElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const nameInput = useRef<HTMLInputElement>(null);
  const speciesInput = useRef<HTMLButtonElement>(null);
  const emailInput = useRef<HTMLInputElement>(null);
  const consentInput = useRef<HTMLInputElement>(null);
  const dedicationInput = useRef<HTMLTextAreaElement>(null);
  const pressedOutside = useRef(false);
  const pressedEscape = useRef(false);
  /** Obrazac zatvoren usred slanja: potvrda se i dalje pokaže, a greška ga ne otvara ponovno. */
  const mounted = useRef(false);
  /** Greška iz 2. koraka pripada imenu: 1. korak se tada otvara na polju za ime. */
  const nameRejected = useRef(false);
  const name = draft.name.trim();

  // Zatvaranje prije nestanka iz stranice vraća fokus na gumb koji je obrazac otvorio.
  useLayoutEffect(() => {
    const node = dialog.current;
    if (!node) return;
    mounted.current = true;
    if (!node.open) node.showModal();
    return () => {
      mounted.current = false;
      node.close();
    };
  }, []);

  // Tipka Escape sluša se na cijeloj stranici: fokus tada ne mora biti u prozoru.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      pressedEscape.current = event.type === "keydown" && event.key === "Escape";
    };
    window.addEventListener("keydown", onKey, true);
    window.addEventListener("keyup", onKey, true);
    return () => {
      window.removeEventListener("keydown", onKey, true);
      window.removeEventListener("keyup", onKey, true);
    };
  }, []);

  // Prazno polje odmah čeka unos; kad je već ispunjeno, fokus ide na naslov, da tipkovnica ne prekrije ostatak.
  useEffect(() => {
    scroller.current?.scrollTo({ top: 0 });
    if (step === 1 && nameRejected.current) {
      nameRejected.current = false;
      nameInput.current?.focus();
      return;
    }
    const target = step === 1 && initial.name === "" ? nameInput.current : step === 2 && initial.email === "" ? emailInput.current : null;
    (target && target.value === "" ? target : heading.current)?.focus({ preventScroll: true });
  }, [step, initial.name, initial.email]);

  const change = (values: Partial<ClaimDraft>, ...cleared: ClaimField[]) => {
    const next = { ...draft, ...values };
    setDraft(next);
    onDraft(next);
    if (cleared.some((key) => errors[key])) {
      setErrors((current) => Object.fromEntries(Object.entries(current).filter(([key]) => !cleared.includes(key as ClaimField))));
    }
  };

  /** Pokazuje greške uz polja i vodi na prvo od njih. */
  const showErrors = (found: ClaimErrors): boolean => {
    setErrors(found);
    const first = (["name", "species", "email", "consent", "dedication"] as const).find((key) => found[key]);
    const inputs = { name: nameInput, species: speciesInput, email: emailInput, consent: consentInput, dedication: dedicationInput };
    if (first) inputs[first].current?.focus();
    return Object.keys(found).length > 0;
  };

  const submitPet = (event: FormEvent) => {
    event.preventDefault();
    if (!showErrors(checkPetStep(draft))) onNext();
  };

  const submitEmail = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    if (Object.keys(checkPetStep(draft)).length > 0) {
      // Tipkom „naprijed” u pregledniku može se doći ovamo i s neispravnim imenom.
      nameRejected.current = Boolean(checkPetStep(draft).name);
      setErrors(checkPetStep(draft));
      onBack();
      return;
    }
    if (showErrors(checkEmailStep(draft))) return;
    onBusy(true);
    try {
      const response = await fetch("/api/livada/tragovi", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: draft.name,
          species: draft.species,
          petal: draft.petal,
          email: draft.email.trim(),
          consent: true,
          newsletter: draft.newsletter,
          anniversary: draft.anniversary,
          dedication: draft.dedication.trim(),
          elapsedMs: Date.now() - draft.startedAt,
          website: "",
        }),
      });
      const data = (await response.json().catch(() => ({}))) as {
        status?: string;
        number?: number;
        error?: string;
        dayKey?: string;
        emailed?: boolean;
        viewUrl?: string;
      };
      if (response.ok && data.status === "visible" && typeof data.number === "number") {
        rememberMine(data.number);
        onSent(draft, {
          number: data.number,
          viewUrl: data.emailed === false && typeof data.viewUrl === "string" ? data.viewUrl : null,
          // Bez poslanog e-maila adresa se ne može potvrditi, pa se ne nudi ni dan godišnjeg podsjetnika.
          dayKey: data.emailed !== false && typeof data.dayKey === "string" ? data.dayKey : null,
        });
        trackEvent("meadowTrail", draft.email);
        return;
      }
      if (!mounted.current) return;
      const found = serverClaimErrors(data.error);
      if (found.name) {
        nameRejected.current = true;
        setErrors(found);
        onBack();
      } else {
        showErrors(found);
      }
    } catch {
      if (mounted.current) showErrors({ form: "failed" });
    } finally {
      onBusy(false);
    }
  };

  const onPointerDown = (event: PointerEvent<HTMLDialogElement>) => {
    pressedOutside.current = event.target === event.currentTarget;
  };

  const title = "font-display text-2xl font-extrabold leading-tight outline-none";
  const progress = (
    <div className="flex items-center gap-3">
      <span className="shrink-0 text-[14px] font-bold text-terracotta-deep">{fill(t.stepOf, { step })}</span>
      <span className="flex flex-1 gap-1.5" aria-hidden="true">
        {[1, 2].map((item) => (
          <span key={item} className={`h-1.5 flex-1 rounded-full ${item <= step ? "bg-terracotta" : "bg-line"}`} />
        ))}
      </span>
    </div>
  );
  const body = "flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto overscroll-contain p-5 sm:p-6";
  const footer = "flex shrink-0 flex-col gap-2 border-t-2 border-line px-5 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 sm:px-6";

  return (
    <dialog
      ref={dialog}
      aria-labelledby="cvijet-naslov"
      onPointerDown={onPointerDown}
      onClick={(event) => {
        if (event.target === event.currentTarget && pressedOutside.current) onClose();
      }}
      onCancel={(event) => {
        if (event.target !== event.currentTarget) return;
        event.preventDefault();
        // Na Androidu tipka natrag stiže ovamo, a ne kroz povijest: iz 2. koraka vodi u 1. Escape uvijek zatvara.
        const escape = pressedEscape.current;
        pressedEscape.current = false;
        if (step === 2 && !escape) onBack();
        else onClose();
      }}
      onClose={(event) => {
        if (event.target === event.currentTarget && !event.currentTarget.open) onClose();
      }}
      className="mx-auto mb-3 mt-auto max-h-[calc(100dvh-1.5rem)] w-[calc(100%-1.5rem)] max-w-md flex-col overflow-hidden rounded-[28px] bg-vanilla text-plum shadow-[0_24px_60px_-24px_rgba(51,36,43,0.6)] backdrop:bg-plum/45 open:flex sm:my-auto"
    >
      {step === 1 ? (
        <form noValidate onSubmit={submitPet} className="flex min-h-0 flex-1 flex-col">
          <div ref={scroller} className={body}>
            {progress}
            <div className="flex flex-col gap-1">
              <h2 id="cvijet-naslov" ref={heading} tabIndex={-1} className={title}>
                {t.nameTitle}
              </h2>
              <p className="text-[15px] leading-snug text-plum-soft">{t.nameLead}</p>
            </div>
            <div className="flex flex-col gap-1.5">
              <label htmlFor="cvijet-ime" className="font-bold">
                {t.nameLabel}
              </label>
              <input
                ref={nameInput}
                id="cvijet-ime"
                value={draft.name}
                maxLength={30}
                autoComplete="off"
                enterKeyHint="next"
                placeholder={t.namePlaceholder}
                aria-required="true"
                aria-invalid={errors.name ? true : undefined}
                aria-describedby={errors.name ? "cvijet-ime-greska" : undefined}
                onChange={(event) => change({ name: event.target.value }, "name")}
                className={cn(field, border(Boolean(errors.name)), "min-h-13")}
              />
              {errors.name ? <FieldError id="cvijet-ime-greska">{t.errors[errors.name]}</FieldError> : null}
            </div>
            <fieldset className="flex flex-col gap-2" aria-describedby={errors.species ? "cvijet-vrsta-greska" : undefined}>
              <legend className="mb-1.5 font-bold">{t.speciesLabel}</legend>
              <div className="flex flex-wrap gap-2">
                {MEADOW_SPECIES.map((key, index) => (
                  <button
                    key={key}
                    ref={index === 0 ? speciesInput : undefined}
                    type="button"
                    aria-pressed={draft.species === key}
                    onClick={() => change({ species: key }, "species")}
                    className={cn(
                      "min-h-11 cursor-pointer rounded-full border-2 px-4 font-semibold",
                      draft.species === key ? "border-teal bg-mint text-teal-deep" : cn("bg-white", border(Boolean(errors.species))),
                    )}
                  >
                    {meadow.species[key]}
                  </button>
                ))}
              </div>
              {errors.species ? <FieldError id="cvijet-vrsta-greska">{t.errors[errors.species]}</FieldError> : null}
            </fieldset>
            <fieldset className="flex flex-col gap-2">
              <legend className="mb-1 font-bold">{t.petalLabel}</legend>
              <p className="-mt-1 text-[14px] text-plum-soft">{t.petalHint}</p>
              <div className="flex flex-wrap gap-1.5">
                {MEADOW_PETALS.map((key) => (
                  <button
                    key={key}
                    type="button"
                    aria-pressed={draft.petal === key}
                    aria-label={meadow.petals[key]}
                    onClick={() => change({ petal: key })}
                    className={cn(
                      "flex size-11 cursor-pointer items-center justify-center rounded-2xl border-2",
                      draft.petal === key ? "border-teal bg-mint" : "border-line bg-line",
                    )}
                  >
                    <FlowerMark petal={key} species={draft.species ?? "drugo"} number={1} size={28} />
                  </button>
                ))}
              </div>
            </fieldset>
          </div>
          <div className={footer}>
            <div className="flex items-center gap-3">
              <button type="button" onClick={onClose} className={quiet}>
                {t.cancel}
              </button>
              <button type="submit" className={cn(primary, "flex-1")}>
                {t.next}
              </button>
            </div>
          </div>
        </form>
      ) : null}

      {step === 2 ? (
        <form noValidate onSubmit={submitEmail} className="flex min-h-0 flex-1 flex-col">
          <div ref={scroller} className={body}>
            {progress}
            <h2 id="cvijet-naslov" ref={heading} tabIndex={-1} className={title}>
              {t.emailTitle}
            </h2>
            <div className="flex items-center gap-2.5 rounded-2xl bg-white py-1 pl-3 pr-2">
              <FlowerMark
                petal={draft.petal}
                species={draft.species ?? "drugo"}
                number={1}
                size={30}
                label={fill(meadow.trail.flowerLabel, { petal: meadow.petals[draft.petal] })}
              />
              <p className="min-w-0 flex-1 text-[15px] font-semibold leading-snug [overflow-wrap:anywhere]">
                {fill(t.summary, { name, species: draft.species ? meadow.species[draft.species] : "" })}
              </p>
              <button type="button" onClick={onBack} className="min-h-11 shrink-0 cursor-pointer px-2 text-[15px] font-bold text-teal-deep underline underline-offset-4">
                {t.change}
              </button>
            </div>
            <p className="text-[15px] leading-relaxed">{t.emailBody}</p>
            <div className="flex flex-col gap-1.5">
              <label htmlFor="cvijet-email" className="font-bold">
                {t.emailLabel}
              </label>
              <input
                ref={emailInput}
                id="cvijet-email"
                type="email"
                inputMode="email"
                autoComplete="email"
                value={draft.email}
                placeholder={t.emailPlaceholder}
                aria-required="true"
                aria-invalid={errors.email ? true : undefined}
                aria-describedby={errors.email ? "cvijet-email-greska" : undefined}
                onChange={(event) => change({ email: event.target.value }, "email")}
                className={cn(field, border(Boolean(errors.email)), "min-h-13")}
              />
              {errors.email ? <FieldError id="cvijet-email-greska">{t.errors[errors.email]}</FieldError> : null}
              <CheckRow
                required
                checked={draft.consent}
                invalid={Boolean(errors.consent)}
                describedBy={errors.consent ? "cvijet-privola-greska" : undefined}
                inputRef={consentInput}
                onChange={(consent) => change({ consent }, "consent")}
              >
                {t.consent} <strong className="font-bold">{t.required}</strong>
              </CheckRow>
              {errors.consent ? <FieldError id="cvijet-privola-greska">{t.errors[errors.consent]}</FieldError> : null}
            </div>
            <div className="flex flex-col gap-1.5">
              <label htmlFor="cvijet-posveta" className="font-bold">
                {t.dedicationLabel} <span className="font-normal text-plum-soft">{t.optional}</span>
              </label>
              <textarea
                ref={dedicationInput}
                id="cvijet-posveta"
                value={draft.dedication}
                maxLength={80}
                rows={2}
                placeholder={t.dedicationPlaceholder}
                aria-invalid={errors.dedication ? true : undefined}
                aria-describedby={errors.dedication ? "cvijet-posveta-greska cvijet-posveta-uputa" : "cvijet-posveta-uputa"}
                onChange={(event) => change({ dedication: event.target.value }, "dedication")}
                className={cn(field, border(Boolean(errors.dedication)), "min-h-13 resize-none py-2.5")}
              />
              {errors.dedication ? <FieldError id="cvijet-posveta-greska">{t.errors[errors.dedication]}</FieldError> : null}
              <p id="cvijet-posveta-uputa" className="text-[14px] leading-snug text-plum-soft">
                {t.dedicationHint} <span className="tabular-nums">{[...draft.dedication.trim()].length}/80</span>
              </p>
            </div>
            <details open={extras} onToggle={(event) => setExtras(event.currentTarget.open)} className="rounded-2xl bg-white px-4">
              <summary className="min-h-11 cursor-pointer py-2.5 text-[15px] font-bold marker:text-terracotta">
                {t.extras} <span className="font-normal text-plum-soft">{t.optional}</span>
              </summary>
              <div className="flex flex-col gap-1 pb-3">
                <CheckRow checked={draft.anniversary} onChange={(anniversary) => change({ anniversary })}>
                  {t.anniversary}
                </CheckRow>
                <CheckRow checked={draft.newsletter} onChange={(newsletter) => change({ newsletter })}>
                  {t.newsletter}
                </CheckRow>
              </div>
            </details>
          </div>
          <div className={footer}>
            {errors.form ? <FieldError id="cvijet-greska">{t.errors[errors.form]}</FieldError> : null}
            <div className="flex items-center gap-3">
              <button type="button" onClick={onBack} className={quiet}>
                {t.back}
              </button>
              {/* Bez `disabled`: gumb tijekom slanja zadržava fokus, a ponovno slanje zaustavlja `submitEmail`. */}
              <button type="submit" aria-disabled={busy || undefined} className={cn(primary, "flex-1")}>
                {busy ? t.sending : t.submit}
              </button>
            </div>
          </div>
        </form>
      ) : null}

      {step === 3 && sent ? (
        <div ref={scroller} className={body}>
          <figure className="flex flex-col items-center gap-1 rounded-3xl bg-mint px-4 pb-4 pt-5">
            <FlowerMark petal={draft.petal} species={draft.species ?? "drugo"} number={sent.number} size={104} />
            <figcaption className="text-center font-display text-2xl font-extrabold leading-tight [overflow-wrap:anywhere]">{name}</figcaption>
          </figure>
          <div className="flex flex-col gap-1.5">
            <h2 id="cvijet-naslov" ref={heading} tabIndex={-1} className={title}>
              {t.sentTitle}
            </h2>
            <p className="text-[16px] leading-relaxed [overflow-wrap:anywhere]">
              {fill(sent.viewUrl ? t.sentBodyNoEmail : t.sentBody, { name, number: sent.number.toLocaleString("hr-HR"), email: draft.email.trim() })}
            </p>
            {sent.viewUrl ? (
              <a href={sent.viewUrl} className="font-bold text-teal-deep underline underline-offset-4 [overflow-wrap:anywhere]">
                {sent.viewUrl}
              </a>
            ) : null}
            {draft.newsletter || draft.anniversary ? (
              <p className="text-[14px] leading-snug text-plum-soft">{sent.viewUrl ? t.sentNoOptIn : t.sentSpam}</p>
            ) : null}
          </div>
          {/* Puno učitavanje, da livada iznova dohvati cvjetove i pokaže novi. */}
          <a href={`/livada?trag=${sent.number}`} className={secondary}>
            {t.sentClose}
          </a>
          <div className="flex flex-col gap-2 rounded-3xl bg-butter p-4">
            <h3 className="font-display text-xl font-extrabold leading-tight">{t.memorialTitle}</h3>
            <p className="text-[15px] leading-relaxed [overflow-wrap:anywhere]">{fill(t.memorialBody, { name })}</p>
            {/* Ime i vrsta putuju iza znaka #, nikad u upitu adrese: /izradi je praćena stranica. */}
            <a href={memorialStartHref(name, draft.species ?? "drugo")} className={cn(primary, "mt-1")}>
              {t.memorialAction}
            </a>
          </div>
          {sent.dayKey ? <RememberDay number={sent.number} dayKey={sent.dayKey} /> : null}
          <p className="text-[14px] leading-snug text-plum-soft">{t.sentFix}</p>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <ShareSheet
              path={`/livada/trag/${sent.number}`}
              title={name}
              text={fill(share.texts.trail, { name })}
              label={share.trailPrompt}
              variant="secondary"
            />
            <button type="button" onClick={onClose} className={quiet}>
              {meadow.card.close}
            </button>
          </div>
        </div>
      ) : null}
    </dialog>
  );
}

/** „Dan kojeg se sjećaš”: ključ stiže u odgovoru na slanje cvijeta i živi samo u ovom prozoru. */
function RememberDay({ number, dayKey }: { number: number; dayKey: string }) {
  const [day, setDay] = useState(0);
  const [month, setMonth] = useState(0);
  const [state, setState] = useState<"idle" | "saving" | "saved">("idle");
  const [error, setError] = useState<string | null>(null);
  const saved = useRef<HTMLParagraphElement>(null);
  const text = t.rememberDay;

  // Gumb nestaje nakon spremanja, pa fokus prelazi na potvrdu.
  useEffect(() => {
    if (state === "saved") saved.current?.focus({ preventScroll: true });
  }, [state]);

  const save = async () => {
    if (state === "saving") return;
    if (month < 1 || day < 1 || day > daysInRememberMonth(month)) {
      setError(text.invalid);
      return;
    }
    setState("saving");
    setError(null);
    try {
      const response = await fetch("/api/livada/dan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ number, key: dayKey, month, day }),
      });
      if (response.ok) {
        setState("saved");
        return;
      }
      setError(response.status === 400 ? text.invalid : text.failed);
    } catch {
      setError(text.failed);
    }
    setState("idle");
  };

  const select = `${control} min-h-12 border-line px-3`;
  return (
    <div className="flex flex-col gap-2 rounded-3xl bg-white p-4">
      <h3 className="font-sans text-[16px] font-bold tracking-normal">
        {text.title} <span className="font-normal text-plum-soft">{t.optional}</span>
      </h3>
      {state === "saved" ? (
        <p ref={saved} tabIndex={-1} role="status" className="text-[15px] font-semibold text-teal-deep outline-none">
          {fill(text.saved, { day, month: text.months[month - 1] })}
        </p>
      ) : (
        <>
          <p className="text-[14px] leading-snug text-plum-soft">{text.hint}</p>
          <div className="flex flex-wrap items-end gap-2">
            <label htmlFor="cvijet-dan" className="flex flex-col gap-1 text-[14px] font-bold">
              {text.day}
              <select id="cvijet-dan" value={day} onChange={(event) => setDay(Number(event.target.value))} className={select}>
                <option value={0}>{text.choose}</option>
                {Array.from({ length: daysInRememberMonth(month || 1) }, (_, index) => (
                  <option key={index + 1} value={index + 1}>
                    {index + 1}.
                  </option>
                ))}
              </select>
            </label>
            <label htmlFor="cvijet-mjesec" className="flex flex-col gap-1 text-[14px] font-bold">
              {text.month}
              <select id="cvijet-mjesec" value={month} onChange={(event) => setMonth(Number(event.target.value))} className={select}>
                <option value={0}>{text.choose}</option>
                {text.months.map((label, index) => (
                  <option key={label} value={index + 1}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="button"
              disabled={day === 0 || month === 0}
              aria-disabled={state === "saving" || undefined}
              onClick={save}
              className="min-h-12 cursor-pointer rounded-full border-2 border-teal bg-mint px-5 font-bold text-teal-deep disabled:cursor-not-allowed disabled:opacity-60 aria-disabled:cursor-wait aria-disabled:opacity-60"
            >
              {state === "saving" ? text.saving : text.save}
            </button>
          </div>
          {error ? <FieldError id="cvijet-dan-greska">{error}</FieldError> : null}
        </>
      )}
    </div>
  );
}
