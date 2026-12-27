"use client";

/* eslint-disable @next/next/no-img-element -- slika živi samo u memoriji preglednika */
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { trackEvent } from "@/components/consent/track-event";
import { downscalePhoto, MAX_PHOTO_BYTES } from "@/components/downscale-photo";
import { CameraIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Field, fieldErrorId, Input, invalidProps, Textarea } from "@/components/ui/field";
import { cn } from "@/lib/cn";
import { MEADOW_SPECIES } from "@/lib/meadow";
import { checkPetName, MAX_SENTENCE_LENGTH } from "@/lib/pet-photos";
import { fill } from "@/lib/text";
import { useHydrated } from "@/lib/use-hydrated";
import { meadow } from "@/messages/hr/meadow";
import { petPhotos } from "@/messages/hr/pet-photos";
import { checkPhotoForm, PHOTO_FORM_FIELDS, serverPhotoErrors, type PhotoFormErrors, type PhotoFormField } from "./form-logic";
import { PhotoSent, type SentPhoto } from "./photo-sent";
import { sendPetPhoto } from "./send-photo";

const t = petPhotos.form;

const fieldId = (field: PhotoFormField) => `ljubimac-${field}`;
const hintId = (field: PhotoFormField) => `${fieldId(field)}-uputa`;

/** Polje s uputom: čitač zaslona uz njega pročita grešku, pa uputu. */
function hintedProps(field: PhotoFormField, error: string | null) {
  const id = fieldId(field);
  return { ...invalidProps(id, error), "aria-describedby": error ? `${fieldErrorId(id)} ${hintId(field)}` : hintId(field) };
}

type Prepared = { image: Blob } | { error: "photo" | "size" };

/** Fotografija se čita odmah pri odabiru: poslije je preglednik unutar aplikacije ponekad više ne može otvoriti. */
async function prepare(file: File): Promise<Prepared> {
  const image = await downscalePhoto(file);
  if (image.size === 0) return { error: "photo" };
  return image.size > MAX_PHOTO_BYTES ? { error: "size" } : { image };
}

function ErrorText({ field, children }: { field: PhotoFormField; children: ReactNode }) {
  return (
    <p id={fieldErrorId(fieldId(field))} role="alert" className="text-sm font-medium text-danger">
      {children}
    </p>
  );
}

/** Izbor jedne mogućnosti s pravim radio poljima, da radi i tipkovnicom i prije nego što stranica oživi. */
function Choice({
  field,
  label,
  options,
  error,
  grow = false,
}: {
  field: "species" | "living";
  label: string;
  options: ReadonlyArray<readonly [value: string, label: string]>;
  error: string | null;
  grow?: boolean;
}) {
  return (
    <fieldset className="flex flex-col gap-1.5" aria-describedby={error ? fieldErrorId(fieldId(field)) : undefined}>
      <legend className="mb-1.5 text-[15px] font-bold">{label}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map(([value, text], index) => (
          <label key={value} className={cn("relative", grow && "flex-1")}>
            <input
              id={index === 0 ? fieldId(field) : undefined}
              type="radio"
              name={field}
              value={value}
              required
              className="peer absolute inset-0 size-full cursor-pointer opacity-0"
            />
            <span
              className={cn(
                "flex min-h-12 items-center justify-center rounded-full border-2 bg-white px-4 text-center text-[15px] font-semibold",
                "peer-checked:border-teal peer-checked:bg-mint peer-checked:text-teal-deep peer-focus-visible:outline-3 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-teal",
                error ? "border-danger" : "border-line",
              )}
            >
              {text}
            </span>
          </label>
        ))}
      </div>
      {error ? <ErrorText field={field}>{error}</ErrorText> : null}
    </fieldset>
  );
}

function CheckRow({ name, error, children }: { name: "consent" | "social" | "newsletter"; error?: string | null; children: ReactNode }) {
  const id = `ljubimac-${name}`;
  return (
    <label className="flex min-h-11 cursor-pointer items-start gap-3 py-1.5 text-[15px] leading-snug">
      <input
        id={id}
        type="checkbox"
        name={name}
        required={name === "consent"}
        {...invalidProps(id, error)}
        className={cn("size-6 shrink-0 cursor-pointer accent-terracotta", error && "outline-2 outline-offset-2 outline-danger")}
      />
      <span>{children}</span>
    </label>
  );
}

function Fields({ again, onSent }: { again: boolean; onSent: (photo: SentPhoto) => void }) {
  const [photo, setPhoto] = useState<{ url: string | null } | null>(null);
  const [living, setLiving] = useState<"any" | "da" | "ne">("any");
  const [errors, setErrors] = useState<PhotoFormErrors>({});
  /** Postotak poslanog; `null` kad se ne šalje. */
  const [percent, setPercent] = useState<number | null>(null);
  const hydrated = useHydrated();
  const form = useRef<HTMLFormElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const prepared = useRef<Promise<Prepared> | null>(null);
  const sending = useRef(false);

  const error = (field: PhotoFormField | "form") => (errors[field] ? petPhotos.errors[errors[field]] : null);
  const clear = (field: string) => setErrors((current) => (field in current ? { ...current, [field]: undefined } : current));

  function pick(file: File | undefined) {
    // Odustajanje u biraču ne smije odnijeti već odabranu fotografiju.
    if (!file) return;
    const job = prepare(file);
    prepared.current = job;
    setPhoto({ url: null });
    clear("photo");
    void job.then((result) => {
      if (prepared.current !== job) return;
      if ("error" in result) {
        prepared.current = null;
        setPhoto(null);
        setErrors((current) => ({ ...current, photo: result.error }));
        return;
      }
      setPhoto({ url: URL.createObjectURL(result.image) });
    });
  }

  // Na sporoj mreži polja se mogu ispuniti i prije nego što stranica oživi; tada se odabrano pročita iz njih.
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      if (!prepared.current && input.current?.files?.length) input.current.dispatchEvent(new Event("change", { bubbles: true }));
      const chosen = form.current?.querySelector<HTMLInputElement>('input[name="living"]:checked')?.value;
      if (chosen === "da" || chosen === "ne") setLiving(chosen);
    });
    if (again) heading.current?.focus();
    return () => cancelAnimationFrame(frame);
  }, [again]);

  /** Pokazuje greške uz polja i vodi na prvo od njih. */
  function showErrors(found: PhotoFormErrors): boolean {
    setErrors(found);
    const first = PHOTO_FORM_FIELDS.find((field) => found[field]);
    if (first) {
      // Na sredinu, da se vide i pitanje iznad polja i greška ispod njega, a ne samo dio polja.
      const target = document.getElementById(fieldId(first));
      target?.focus({ preventScroll: true });
      target?.scrollIntoView({ block: "center" });
    }
    return Object.keys(found).length > 0;
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (sending.current) return;
    const body = new FormData(event.currentTarget);
    if (showErrors(checkPhotoForm(body, prepared.current !== null))) return;
    sending.current = true;
    setPercent(0);
    const ready = await prepared.current;
    if (ready && "image" in ready) {
      body.set("file", ready.image, "fotografija.jpg");
      // Od otvaranja stranice, a ne od oživljavanja: obrazac ispunjen na sporoj mreži inače bi izgledao kao robot.
      body.set("elapsedMs", String(Math.round(performance.now())));
      const answer = await sendPetPhoto(body, setPercent);
      if ("status" in answer) {
        const name = checkPetName(body.get("name"));
        const email = String(body.get("email")).trim();
        trackEvent("petPhoto", email);
        onSent({
          name: name.ok ? name.name : "",
          living: body.get("living") === "da",
          email,
          newsletter: body.get("newsletter") === "on",
          no: answer.no,
          url: photo?.url ?? URL.createObjectURL(ready.image),
        });
        return;
      }
      showErrors(serverPhotoErrors(answer.error));
    } else {
      showErrors({ photo: ready?.error ?? "photo" });
    }
    sending.current = false;
    setPercent(null);
  }

  const sentence = t.sentence[living];
  const busy = percent !== null;
  return (
    <form
      ref={form}
      noValidate
      onSubmit={submit}
      onChange={(event) => {
        const { name, value } = event.target as unknown as HTMLInputElement;
        clear(name);
        if (name === "living" && (value === "da" || value === "ne")) setLiving(value);
      }}
      className="flex flex-col gap-6"
    >
      <h2 ref={heading} tabIndex={-1} className="font-display text-3xl font-extrabold leading-tight outline-none sm:text-4xl">
        {t.title}
      </h2>
      <div className="flex flex-col gap-1.5">
        <div
          className={cn(
            "relative flex min-h-32 items-center gap-4 rounded-3xl border-2 border-dashed bg-mint p-4 has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-teal",
            errors.photo ? "border-danger" : "border-teal",
          )}
        >
          <input
            ref={input}
            id={fieldId("photo")}
            type="file"
            accept="image/*"
            required
            aria-label={photo ? t.photo.change : t.photo.choose}
            {...hintedProps("photo", error("photo"))}
            onChange={(event) => pick(event.target.files?.[0])}
            className="absolute inset-0 size-full cursor-pointer opacity-0 file:cursor-pointer"
          />
          {/* Leži iznad polja; bez ovoga dodir na fotoaparat ili sličicu ne bi otvorio birač. */}
          <span className="pointer-events-none relative flex size-24 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-white text-teal">
            <CameraIcon size={32} />
            {/* Ako preglednik sliku ne zna prikazati, ispod nje ostaje fotoaparat, a odlučuje poslužitelj. */}
            {photo?.url ? (
              <img
                key={photo.url}
                src={photo.url}
                alt={t.photo.alt}
                onError={(event) => {
                  event.currentTarget.hidden = true;
                }}
                className="absolute inset-0 size-full bg-white object-cover"
              />
            ) : null}
          </span>
          <span className="text-[17px] font-bold text-teal-deep underline underline-offset-4" aria-hidden="true">
            {photo ? (photo.url ? t.photo.change : t.photo.preparing) : t.photo.choose}
          </span>
        </div>
        <p id={hintId("photo")} className="text-sm text-plum-soft">
          {t.photo.hint}
        </p>
        {errors.photo ? <ErrorText field="photo">{error("photo")}</ErrorText> : null}
      </div>

      <Field label={t.name} htmlFor={fieldId("name")} error={error("name")}>
        <Input
          id={fieldId("name")}
          name="name"
          required
          maxLength={30}
          autoComplete="off"
          placeholder={t.namePlaceholder}
          {...invalidProps(fieldId("name"), error("name"))}
        />
      </Field>
      <Choice field="species" label={t.species} options={MEADOW_SPECIES.map((key) => [key, meadow.species[key]] as const)} error={error("species")} />
      <Choice
        field="living"
        label={t.living.label}
        options={[
          ["da", t.living.da],
          ["ne", t.living.ne],
        ]}
        error={error("living")}
        grow
      />
      <Field label={sentence.label} htmlFor={fieldId("sentence")} hint={<span id={hintId("sentence")}>{t.sentence.hint}</span>} error={error("sentence")}>
        <Textarea
          id={fieldId("sentence")}
          name="sentence"
          required
          rows={2}
          maxLength={MAX_SENTENCE_LENGTH}
          placeholder={sentence.placeholder}
          className="min-h-24! resize-none"
          {...hintedProps("sentence", error("sentence"))}
        />
      </Field>
      <Field label={t.email} htmlFor={fieldId("email")} hint={<span id={hintId("email")}>{t.emailHint}</span>} error={error("email")}>
        <Input
          id={fieldId("email")}
          name="email"
          type="email"
          inputMode="email"
          autoComplete="email"
          required
          maxLength={254}
          placeholder={t.emailPlaceholder}
          {...hintedProps("email", error("email"))}
        />
      </Field>
      <div className="flex flex-col gap-1.5">
        <CheckRow name="consent" error={error("consent")}>
          {t.consent} <strong className="font-bold">{t.required}</strong>
        </CheckRow>
        {errors.consent ? <ErrorText field="consent">{error("consent")}</ErrorText> : null}
        <CheckRow name="social">
          {t.social} <span className="text-plum-soft">{t.optional}</span>
        </CheckRow>
        <CheckRow name="newsletter">
          {t.newsletter} <span className="text-plum-soft">{t.optional}</span>
        </CheckRow>
      </div>
      <div className="hidden" aria-hidden="true">
        <label htmlFor="ljubimac-website">Web</label>
        <input id="ljubimac-website" name="website" tabIndex={-1} autoComplete="off" />
      </div>
      <div className="flex flex-col gap-2">
        {errors.form ? (
          <p role="alert" className="text-[15px] font-medium text-danger">
            {error("form")}
          </p>
        ) : null}
        {/* Tijekom slanja bez `disabled`, da gumb zadrži fokus; ponovno slanje zaustavlja `sending`. */}
        <Button type="submit" disabled={!hydrated} aria-disabled={busy || undefined} className="w-full tabular-nums aria-disabled:cursor-wait aria-disabled:bg-terracotta-deep">
          {percent === null ? t.submit : percent < 100 ? fill(t.sending, { percent }) : t.finishing}
        </Button>
        <p role="status" className="sr-only">
          {busy ? t.sendingStatus : ""}
        </p>
      </div>
    </form>
  );
}

/** Obrazac i zahvala na istom mjestu; „Objavi još jednu” otvara prazan obrazac. */
export function PetPhotoForm() {
  const [sent, setSent] = useState<SentPhoto | null>(null);
  const [again, setAgain] = useState(false);

  return (
    <section id="posalji" tabIndex={-1} className="min-w-0 scroll-mt-6 outline-none">
      {sent ? (
        <PhotoSent
          photo={sent}
          onAgain={() => {
            setAgain(true);
            setSent(null);
          }}
        />
      ) : (
        <Fields again={again} onSent={setSent} />
      )}
    </section>
  );
}
