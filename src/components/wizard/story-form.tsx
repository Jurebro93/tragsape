"use client";

import type { Route } from "next";
import Link from "next/link";
import { unstable_rethrow } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { goToReviewAction, saveStoryAction, type SaveStoryResult } from "@/app/izradi/actions";
import { ArrowRightIcon } from "@/components/icons";
import { PhotoUploader } from "@/components/wizard/photo-uploader";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field, Input, Textarea } from "@/components/ui/field";
import { DEDICATION_MAX, type Photo } from "@/lib/memorial";
import {
  changedStoryFields,
  mergeStoryValues,
  storedStoryValues,
  storyFieldErrors,
  type StoryFieldErrors,
  type StoryValues,
} from "@/lib/story-values";
import { fill } from "@/lib/text";
import { takeHandoff } from "@/lib/tools/handoff";
import { storyHelper } from "@/messages/hr/story-helper";
import { wizard } from "@/messages/hr/wizard";
import { InAppBrowserNote } from "@/components/wizard/in-app-browser-note";

const text = wizard.story;

/** Polja redom kojim stoje u obrascu; ključ je i `id` polja. */
const FIELD_ORDER: ReadonlyArray<keyof StoryValues> = ["dedication", "traits", "nicknames", "toy", "treat", "place", "habits", "story", "video"];

/**
 * Drugi korak. Svako polje se sprema kad ga korisnik napusti, pa se nacrt ne gubi. Šalju se samo polja
 * koja je korisnik promijenio: Next posjećenu stranicu čuva skrivenu, pa obrazac zna biti stariji od
 * baze, u koju u međuvremenu pišu i pomoćnik za priču, suradnik ili drugi uređaj.
 */
export function StoryForm({
  memorialId,
  initial,
  photos,
  coverPhotoId,
  photoLimit,
  isPaid,
  canSaveLater = false,
}: {
  memorialId: string;
  initial: StoryValues;
  photos: Photo[];
  coverPhotoId: string | null;
  photoLimit: number;
  isPaid: boolean;
  /** Anonimnom vlasniku nudi se da nacrt veže uz e-mail prije nego što nastavi. */
  canSaveLater?: boolean;
}) {
  const [values, setValues] = useState(initial);
  const [status, setStatus] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<StoryFieldErrors>({});
  const [leaving, startLeaving] = useTransition();
  // Zadnje poznato stanje u bazi: s poslužitelja ili nakon vlastitog spremanja.
  const [saved, setSaved] = useState(initial);
  const serverState = JSON.stringify(initial);
  const [seenServerState, setSeenServerState] = useState(serverState);
  if (seenServerState !== serverState) {
    setSeenServerState(serverState);
    setValues((current) => mergeStoryValues(current, saved, initial));
    setSaved(initial);
  }

  // Posveta složena u alatu za posvetu stiže kroz memoriju kartice (nikad kroz adresu) i upisuje se
  // samo u prazno polje; sprema se kao i svako drugo polje, pri napuštanju polja ili nastavku.
  useEffect(() => {
    const carried = takeHandoff("dedication");
    if (carried !== "") {
      // Nakon iscrtavanja, da se stanje ne mijenja usred samog efekta.
      queueMicrotask(() =>
        setValues((current) => (current.dedication.trim() === "" ? { ...current, dedication: carried } : current)),
      );
    }
  }, []);

  function set<K extends keyof StoryValues>(key: K, value: string) {
    setValues((current) => ({ ...current, [key]: value }));
  }

  /** Ispravna polja se spremaju i kad neko drugo nije ispravno; ono dobiva poruku uz sebe. */
  async function save(): Promise<{ ok: boolean; invalid: StoryFieldErrors }> {
    const patch = changedStoryFields(values, saved);
    if (Object.keys(patch).length === 0) {
      setFieldErrors({});
      setStatus((current) => (current === "error" ? "idle" : current));
      return { ok: true, invalid: {} };
    }
    setStatus("saving");
    // Prekid veze ne smije zamijeniti obrazac stranicom greške: upisano ostaje, uz poruku.
    const result: SaveStoryResult = await saveStoryAction(memorialId, patch).catch(() => ({ ok: false, error: text.saveError }));
    if (result.ok || result.fields) {
      const invalid = result.ok ? {} : storyFieldErrors(result.fields ?? {});
      // Samo poslana polja: ostala su za ovog korisnika i dalje onakva kakva su bila u bazi.
      setSaved((current) => mergeStoryValues(current, saved, storedStoryValues(values, saved, invalid)));
      setFieldErrors(invalid);
      setStatus(result.ok ? "saved" : "error");
      setError(result.ok ? null : result.error);
      return { ok: result.ok, invalid };
    }
    setStatus("error");
    setError(result.error);
    return { ok: false, invalid: {} };
  }

  /** „Na pregled” staje na prvom neispravnom polju; „Preskoči” sprema što može i ide dalje. */
  function next(skipInvalid: boolean) {
    startLeaving(async () => {
      const { ok, invalid } = await save();
      const first = FIELD_ORDER.find((key) => invalid[key]);
      if (!ok && !(skipInvalid && first)) {
        if (first) {
          document.getElementById(first)?.focus();
        }
        return;
      }
      try {
        await goToReviewAction(memorialId);
      } catch (failure) {
        // Uspješan prelazak je također iznimka (preusmjeravanje), pa ide dalje.
        unstable_rethrow(failure);
        setStatus("error");
        setError(text.saveError);
      }
    });
  }

  return (
    <div className="flex flex-col gap-5" onBlur={() => void save()}>
      {/* Fotografija i posveta nisu obavezne; tko zapne, ide dalje bez njih. */}
      <button
        type="button"
        onClick={() => next(true)}
        disabled={leaving}
        className="min-h-11 self-start text-[15px] font-bold text-teal underline underline-offset-4 disabled:opacity-60"
      >
        {text.skip}
      </button>
      <Card className="flex flex-col gap-4">
        <h2 className="text-2xl font-extrabold">{text.photos.title}</h2>
        <InAppBrowserNote />
        <PhotoUploader
          onLater={() => {
            // Bez fotografije se ide dalje na posvetu; fotografija se može dodati kad god.
            const dedication = document.getElementById("dedication");
            dedication?.scrollIntoView({ behavior: "smooth", block: "center" });
            dedication?.focus({ preventScroll: true });
          }}
          memorialId={memorialId}
          initialPhotos={photos}
          initialCoverId={coverPhotoId}
          limit={photoLimit}
          isPaid={isPaid}
        />
      </Card>

      <Card className="flex flex-col gap-4">
        <Field
          label={text.dedication}
          htmlFor="dedication"
          error={fieldErrors.dedication}
          optional
          hint={`${text.dedicationHint} ${fill(text.counter, { n: values.dedication.length, max: DEDICATION_MAX })}`}
        >
          <Textarea
            id="dedication"
            maxLength={DEDICATION_MAX}
            value={values.dedication}
            onChange={(event) => set("dedication", event.target.value)}
            placeholder={text.dedicationPlaceholder}
          />
        </Field>
      </Card>

      {/* Početak izrade traži samo ime i vrstu, pa ostalo o ljubimcu stoji ovdje, prije plaćenog dijela. */}
      <Link
        href={`/izradi/${memorialId}/ljubimac` as Route}
        className="flex min-h-16 items-center justify-between gap-3 rounded-3xl bg-white px-5 font-bold text-plum no-underline hover:underline"
      >
        {text.basicsLink}
        <ArrowRightIcon size={18} className="shrink-0 text-teal" />
      </Link>

      <Card className="flex flex-col gap-5">
        <div className="flex flex-col gap-1.5">
          <h2 className="text-2xl font-extrabold">{text.more.title}</h2>
          {isPaid ? null : <p className="text-sm text-plum-soft">{text.more.note}</p>}
        </div>
        <Field label={text.more.traits} htmlFor="traits" error={fieldErrors.traits} optional hint={text.more.listHint}>
          <Input
            id="traits"
            value={values.traits}
            onChange={(event) => set("traits", event.target.value)}
            placeholder={text.more.traitsPlaceholder}
          />
        </Field>
        <Field label={text.more.nicknames} htmlFor="nicknames" error={fieldErrors.nicknames} optional hint={text.more.listHint}>
          <Input
            id="nicknames"
            value={values.nicknames}
            onChange={(event) => set("nicknames", event.target.value)}
            placeholder={text.more.nicknamesPlaceholder}
          />
        </Field>
        <Field label={text.more.toy} htmlFor="toy" error={fieldErrors.toy} optional>
          <Input id="toy" maxLength={120} value={values.toy} onChange={(event) => set("toy", event.target.value)} />
        </Field>
        <Field label={text.more.treat} htmlFor="treat" error={fieldErrors.treat} optional>
          <Input
            id="treat"
            maxLength={120}
            value={values.treat}
            onChange={(event) => set("treat", event.target.value)}
          />
        </Field>
        <Field label={text.more.place} htmlFor="place" error={fieldErrors.place} optional>
          <Input
            id="place"
            maxLength={120}
            value={values.place}
            onChange={(event) => set("place", event.target.value)}
          />
        </Field>
        <Field label={text.more.habits} htmlFor="habits" error={fieldErrors.habits} optional>
          <Textarea
            id="habits"
            maxLength={600}
            value={values.habits}
            onChange={(event) => set("habits", event.target.value)}
          />
        </Field>
        <Field label={text.more.story} htmlFor="story" error={fieldErrors.story} optional hint={text.more.storyHint}>
          <Textarea
            id="story"
            maxLength={20000}
            className="min-h-56"
            value={values.story}
            onChange={(event) => set("story", event.target.value)}
          />
        </Field>
        {isPaid ? (
          <Link
            href={`/izradi/${memorialId}/pomocnik` as Route}
            className="-mt-2 min-h-11 content-center text-[15px] font-semibold"
          >
            {storyHelper.link}
          </Link>
        ) : (
          <p className="-mt-2 text-sm text-plum-soft">{storyHelper.paidNote}</p>
        )}
        <Field label={text.more.video} htmlFor="video" error={fieldErrors.video} optional hint={text.more.videoHint}>
          <Input
            id="video"
            type="url"
            inputMode="url"
            maxLength={300}
            value={values.video}
            onChange={(event) => set("video", event.target.value)}
          />
        </Field>
      </Card>

      <p className="min-h-6 text-sm text-plum-soft" aria-live="polite">
        {status === "saving" ? text.saving : status === "saved" ? text.saved : null}
        {status === "error" ? <span className="font-medium text-danger">{error ?? text.saveError}</span> : null}
      </p>
      <Button onClick={() => next(false)} disabled={leaving}>
        {leaving ? text.saving : text.next}
      </Button>
      {canSaveLater ? (
        <Link
          href={`/izradi/${memorialId}/spremi` as Route}
          className="min-h-11 content-center self-center text-[15px] font-semibold"
        >
          {wizard.saveLater}
        </Link>
      ) : null}
    </div>
  );
}
