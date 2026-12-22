"use client";

import { useActionState, useState, useTransition } from "react";
import { keepValues } from "@/lib/keep-values";
import { publishFreeAction } from "@/app/izradi/actions";
import {
  applyPackageAndPublishAction,
  checkMemorialPromoAction,
  publishPaidDraftAction,
  startMemorialCheckoutAction,
  type CheckoutState,
  type PromoCheck,
} from "@/app/izradi/checkout-actions";
import { EmailCodeForm } from "@/components/auth/email-code-form";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field, Input } from "@/components/ui/field";
import { catchFailure } from "@/lib/action-failure";
import { cn } from "@/lib/cn";
import { formatEuro } from "@/lib/format";
import { fill } from "@/lib/text";
import { common } from "@/messages/hr/common";
import { account } from "@/messages/hr/account";
import { gift } from "@/messages/hr/gift";
import { marketing } from "@/messages/hr/marketing";
import { wizard } from "@/messages/hr/wizard";

const text = wizard.review;

const failed = () => ({ error: common.errors.generic });

/** Popust za sljedeći plaćeni spomen: iznos za naplatu i postotak. Računa ga poslužitelj. */
export type RepeatPrice = { totalCents: number; pct: number };

/** Cijene paketa u centima. `memorialPortrait` je null dok se taj paket ne prodaje. */
export type PackagePrices = {
  memorial: number;
  memorialPortrait: number | null;
  /** Kupac već ima plaćen spomen, pa plaća manje od cijene iz cjenika. */
  repeat?: { memorial: RepeatPrice | null; memorialPortrait: RepeatPrice | null };
  /** Bazne cijene istih paketa; ističu se uz cijenu. */
  base?: { memorial: number; memorialPortrait: number | null };
};

type Choice = "free" | "memorial" | "memorial_portrait";
type Visibility = "public" | "unlisted" | "private";
const VISIBILITIES: readonly Visibility[] = ["public", "unlisted", "private"];

/** Rečenice o nacrtu koje stoje iznad izbora paketa; slaže ih poslužitelj iz spremljenih podataka. */
export type PublishSummary = { saved: string; freeShows: string; paidShows: string | null };

/**
 * Zadnji korak, na jednom ekranu: paket, e-mail i objava ili plaćanje. Anonimni vlasnik upisuje
 * e-mail ovdje i potvrđuje ga poslije (odluka vlasnika 14. 12. 2026.). Plaćanje dolazi tek nakon
 * pregleda i bez ikakvog požurivanja; iznos uvijek računa poslužitelj.
 */
export function PublishPanel({
  memorialId,
  canPublish,
  prices,
  checkoutReady,
  allowFree = true,
  available = null,
  title = text.choose,
  summary = null,
  defaultVisibility = "public",
  initialPromo = null,
}: {
  memorialId: string;
  /** Korisnik je prijavljen s potvrđenim e-mailom, pa ga ne treba upisivati. */
  canPublish: boolean;
  prices: PackagePrices | null;
  checkoutReady: boolean;
  /** Nadogradnja već objavljenog besplatnog spomena ne nudi ponovnu besplatnu objavu. */
  allowFree?: boolean;
  /** Već plaćen ili poklonjen paket koji čeka na računu. */
  available?: { id: string; tier: "memorial" | "portrait" } | null;
  /** Naslov kartice; kod već objavljenog spomena govori o dodavanju Memorijala. */
  title?: string;
  summary?: PublishSummary | null;
  /** Vidljivost koja je odabrana pri otvaranju: ona koju spomen već ima. */
  defaultVisibility?: Visibility;
  /** Kod iz poveznice u e-mailu, već provjeren na poslužitelju za paket Memorijal. */
  initialPromo?: { code: string; check: PromoCheck | null } | null;
}) {
  const path = `/izradi/${memorialId}/pregled`;
  const [choice, setChoice] = useState<Choice>(allowFree ? "free" : "memorial");
  const product: "memorial" | "memorial_portrait" = choice === "memorial_portrait" ? "memorial_portrait" : "memorial";
  const [freeState, freeAction, publishing] = useActionState(
    catchFailure(publishFreeAction.bind(null, memorialId), failed),
    { error: null },
  );
  const [paidState, paidAction, redirecting] = useActionState(
    catchFailure(startMemorialCheckoutAction.bind(null, memorialId, path), failed),
    { error: null },
  );
  const [visibility, setVisibility] = useState<Visibility>(defaultVisibility);
  const [showPromo, setShowPromo] = useState(initialPromo !== null);
  const [promo, setPromo] = useState(initialPromo?.code ?? "");
  const [promoCheck, setPromoCheck] = useState<PromoCheck | null>(initialPromo?.check ?? null);
  const [checkingPromo, startPromoCheck] = useTransition();
  const promoFree = promoCheck?.ok === true && promoCheck.totalCents === 0;
  const productName = product === "memorial_portrait" ? text.paid.portrait : text.paid.memorial;
  const needsEmail = !canPublish;
  const existingEmail = freeState.existingEmail ?? paidState.existingEmail;

  function applyPromo() {
    startPromoCheck(async () => {
      setPromoCheck(
        await checkMemorialPromoAction(memorialId, product, promo).catch(() => ({ ok: false as const, error: common.errors.generic })),
      );
    });
  }

  if (existingEmail) {
    return (
      <Card className="flex flex-col gap-4">
        <div className="flex flex-col gap-1.5">
          <h2 className="text-2xl font-extrabold">{text.emailField.existingTitle}</h2>
          <p className="text-plum-soft">{fill(text.emailField.existingBody, { email: existingEmail })}</p>
        </div>
        <EmailCodeForm next={path} sentTo={existingEmail} />
      </Card>
    );
  }

  if (available) {
    return <AvailablePackage memorialId={memorialId} available={available} defaultVisibility={defaultVisibility} />;
  }

  const options: Array<{
    key: Choice;
    name: string;
    body: string;
    /** Iznos za naplatu bez koda. */
    price: number | null;
    repeat?: { pct: number; before: number } | null;
    base?: number;
  }> = [];
  if (allowFree) {
    options.push({ key: "free", name: text.free.name, body: text.free.body, price: null });
  }
  if (prices) {
    options.push({
      key: "memorial",
      name: text.paid.memorial,
      body: text.paid.memorialBody,
      price: prices.repeat?.memorial?.totalCents ?? prices.memorial,
      repeat: prices.repeat?.memorial ? { pct: prices.repeat.memorial.pct, before: prices.memorial } : null,
      base: prices.base?.memorial,
    });
    if (prices.memorialPortrait !== null) {
      options.push({
        key: "memorial_portrait",
        name: text.paid.portrait,
        body: text.paid.portraitBody,
        price: prices.repeat?.memorialPortrait?.totalCents ?? prices.memorialPortrait,
        repeat: prices.repeat?.memorialPortrait
          ? { pct: prices.repeat.memorialPortrait.pct, before: prices.memorialPortrait }
          : null,
        base: prices.base?.memorialPortrait ?? undefined,
      });
    }
  }
  const paid = choice !== "free";
  const action = paid ? paidAction : freeAction;
  const error = paid ? paidState.error : freeState.error;
  const pending = paid ? redirecting : publishing;
  const listPrice = options.find((option) => option.key === choice)?.price ?? null;
  const toPay = promoCheck?.ok ? promoCheck.totalCents : listPrice;

  return (
    <Card className="flex flex-col gap-5">
      <h2 className="text-[28px] font-extrabold">{title}</h2>
      {summary ? (
        <div className="-mt-2 flex flex-col gap-1 text-[15px] text-plum-soft">
          <p className="font-bold text-plum">{summary.saved}</p>
          {allowFree ? <p>{summary.freeShows}</p> : null}
          {summary.paidShows ? <p>{summary.paidShows}</p> : null}
        </div>
      ) : null}
      <form action={action} onSubmit={keepValues(action)} className="flex flex-col gap-5">
        {/* Besplatni spomen je uvijek javan; privatnost bira samo tko uzima Memorijal. */}
        {paid && checkoutReady ? null : <input type="hidden" name="visibility" value="public" />}
        <fieldset className="flex flex-col gap-2.5">
          <legend className="sr-only">{title}</legend>
          {options.map((option) => (
            <label
              key={option.key}
              className={cn(
                "flex cursor-pointer items-start gap-3 rounded-2xl border-2 p-4",
                choice === option.key ? "border-teal bg-mint" : "border-line bg-white",
              )}
            >
              <input
                type="radio"
                name="product"
                value={option.key}
                checked={choice === option.key}
                onChange={() => {
                  setChoice(option.key);
                  // Kod iz poveznice provjeren je za Memorijal; za drugi paket se provjerava ponovno.
                  setPromoCheck(option.key === "memorial" && initialPromo && promo === initialPromo.code ? initialPromo.check : null);
                }}
                className="mt-1 size-5 accent-teal"
              />
              <span className="flex flex-1 flex-col gap-0.5">
                <span className="flex items-baseline justify-between gap-3">
                  <span className="font-display text-xl font-extrabold">{option.name}</span>
                  <span className="shrink-0 font-bold">
                    {option.price === null
                      ? text.free.price
                      : formatEuro(option.key === choice && promoCheck?.ok ? promoCheck.totalCents : option.price)}
                  </span>
                </span>
                {option.key === choice && promoCheck?.ok ? (
                  <span className="self-end text-[13px] text-plum-soft">
                    {fill(text.paid.promoPrice, {
                      code: promoCheck.code,
                      before: formatEuro(option.price ?? promoCheck.subtotalCents),
                    })}
                  </span>
                ) : option.repeat ? (
                  <span className="self-end text-[13px] text-plum-soft">
                    {fill(text.paid.repeatPrice, { pct: option.repeat.pct, before: formatEuro(option.repeat.before) })}
                  </span>
                ) : null}
                {option.base !== undefined ? (
                  <span className="self-end text-[13px] text-plum-soft">
                    {fill(common.price.base, { amount: formatEuro(option.base) })}
                  </span>
                ) : null}
                <span className="text-[15px] text-plum-soft">{option.body}</span>
              </span>
            </label>
          ))}
        </fieldset>

        {needsEmail ? (
          <Field label={text.emailField.label} htmlFor="publish-email" hint={text.emailField.hint}>
            <Input
              id="publish-email"
              name="email"
              type="email"
              inputMode="email"
              autoComplete="email"
              required
              maxLength={254}
              placeholder={text.emailField.placeholder}
            />
          </Field>
        ) : null}

        {paid && checkoutReady ? (
          <>
            <VisibilityChoice value={visibility} onChange={setVisibility} />
            <label className="flex cursor-pointer items-start gap-3 text-[15px]">
              <input type="checkbox" name="reminders" defaultChecked className="mt-0.5 size-6 shrink-0 accent-teal" />
              <span>{text.paid.reminders}</span>
            </label>
            {showPromo ? (
              <Field label={text.paid.promo} htmlFor="promo" optional>
                <div className="flex gap-2">
                  <Input
                    id="promo"
                    name="promo"
                    maxLength={40}
                    autoComplete="off"
                    autoCapitalize="characters"
                    autoFocus={initialPromo === null}
                    value={promo}
                    onChange={(event) => {
                      setPromo(event.target.value);
                      setPromoCheck(null);
                    }}
                    onKeyDown={(event) => {
                      if (event.key === "Enter") {
                        event.preventDefault();
                        applyPromo();
                      }
                    }}
                  />
                  <Button type="button" variant="secondary" size="md" className="shrink-0" disabled={checkingPromo} onClick={applyPromo}>
                    {checkingPromo ? text.paid.promoChecking : text.paid.promoApply}
                  </Button>
                </div>
              </Field>
            ) : (
              <button
                type="button"
                onClick={() => setShowPromo(true)}
                className="min-h-11 self-start text-[15px] font-bold text-teal underline underline-offset-4"
              >
                {text.paid.promoToggle}
              </button>
            )}
            <div aria-live="polite">
              {promoCheck && !promoCheck.ok ? <p className="text-sm font-medium text-danger">{promoCheck.error}</p> : null}
              {promoCheck?.ok && !promoFree ? (
                // Iznosi stoje jednom, uz paket; ovdje samo potvrda da je kod prihvaćen.
                <p className="rounded-2xl bg-mint px-4 py-3 text-[15px] font-medium">
                  {fill(text.paid.promoApplied, { code: promoCheck.code })}
                </p>
              ) : null}
              {promoCheck?.ok && promoFree ? (
                <PromoFreeNotice code={promoCheck.code} product={product} productName={productName} />
              ) : null}
            </div>
            {promoFree ? null : (
              <label className="flex cursor-pointer items-start gap-3 text-[15px]">
                <input type="checkbox" name="waiver" required className="mt-0.5 size-6 shrink-0 accent-teal" />
                <span>{text.paid.waiver}</span>
              </label>
            )}
          </>
        ) : null}

        {paid && !checkoutReady ? (
          <p className="rounded-2xl bg-butter px-4 py-3 text-[15px] font-medium">{text.paid.notConfigured}</p>
        ) : null}

        {error ? (
          <p className="text-sm font-medium text-danger" role="alert">
            {error}
          </p>
        ) : null}

        {!paid || checkoutReady ? (
          <Button type="submit" disabled={pending || checkingPromo}>
            {!paid
              ? publishing
                ? text.free.publishing
                : text.free.action
              : promoFree
                ? redirecting
                  ? text.paid.promoFree.publishing
                  : text.paid.promoFree.action
                : redirecting
                  ? text.paid.redirecting
                  : toPay !== null
                    ? fill(text.paid.pay, { amount: formatEuro(toPay) })
                    : text.paid.action}
          </Button>
        ) : null}
        {paid && checkoutReady && !promoFree ? <p className="-mt-2 text-center text-sm text-plum-soft">{text.paid.oneOff}</p> : null}
      </form>
    </Card>
  );
}

/** Obavijest da kod pokriva cijeli paket: što kupac dobiva i da se ništa ne naplaćuje. */
function PromoFreeNotice({
  code,
  product,
  productName,
}: {
  code: string;
  product: "memorial" | "memorial_portrait";
  productName: string;
}) {
  const t = text.paid.promoFree;
  const tiers = marketing.pricing.tiers;
  const features: readonly string[] =
    product === "memorial_portrait" ? [...tiers.memorial.features, ...tiers.portrait.features] : tiers.memorial.features;
  return (
    <div className="flex flex-col gap-2 rounded-2xl bg-mint px-4 py-3 text-[15px]" role="status">
      <p className="font-display text-lg font-extrabold">{fill(t.title, { code })}</p>
      <p>{fill(t.body, { product: productName })}</p>
      <p className="font-bold">{t.lead}</p>
      <ul className="list-disc pl-5">
        {features.map((feature) => (
          <li key={feature}>{feature}</li>
        ))}
      </ul>
    </div>
  );
}

/** Tko smije vidjeti spomen; nudi se uz svaki plaćeni paket. Šalje polje `visibility`. */
function VisibilityChoice({ value, onChange }: { value: Visibility; onChange: (value: Visibility) => void }) {
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-1 font-bold">{text.paid.visibility}</legend>
      {VISIBILITIES.map((option) => (
        <label
          key={option}
          className={cn(
            "flex min-h-11 cursor-pointer items-start gap-3 rounded-2xl border-2 px-4 py-3",
            value === option ? "border-teal bg-mint" : "border-line bg-white",
          )}
        >
          <input
            type="radio"
            name="visibility"
            value={option}
            checked={value === option}
            onChange={() => onChange(option)}
            className="mt-0.5 size-5 shrink-0 accent-teal"
          />
          <span className="flex flex-col gap-0.5">
            <span className="font-bold">{text.paid.visibilityOptions[option]}</span>
            <span className="text-[14px] text-plum-soft">{text.paid.visibilityHints[option]}</span>
          </span>
        </label>
      ))}
      <p className="text-[14px] text-plum-soft">{text.paid.visibilityLater}</p>
    </fieldset>
  );
}

/** Paket koji već čeka na računu (poklon ili ranije plaćen): primjena bez novog plaćanja, uz izbor vidljivosti. */
function AvailablePackage({
  memorialId,
  available,
  defaultVisibility,
}: {
  memorialId: string;
  available: { id: string; tier: "memorial" | "portrait" };
  defaultVisibility: Visibility;
}) {
  return (
    <VisibilityAndPublish
      action={applyPackageAndPublishAction.bind(null, memorialId, available.id)}
      title={gift.available.title}
      body={fill(gift.available.body, { tier: account.tier[available.tier] })}
      submitLabel={gift.available.apply}
      pendingLabel={gift.available.applying}
      defaultVisibility={defaultVisibility}
    />
  );
}

/** Nacrt koji već ima plaćeni paket: bez cijena i bez besplatnog spomena, samo vidljivost i objava. */
export function PaidDraftPanel({
  memorialId,
  tier,
  defaultVisibility,
}: {
  memorialId: string;
  tier: "memorial" | "portrait";
  /** Vidljivost koju spomen već ima: povučeni privatni spomen kreće od privatnog. */
  defaultVisibility: Visibility;
}) {
  return (
    <VisibilityAndPublish
      action={publishPaidDraftAction.bind(null, memorialId)}
      title={text.ready.title}
      body={fill(text.ready.body, { tier: account.tier[tier] })}
      submitLabel={text.ready.action}
      pendingLabel={text.ready.publishing}
      defaultVisibility={defaultVisibility}
    />
  );
}

/** Zajednički obrazac za objavu bez plaćanja: obavijest o paketu, izbor vidljivosti i gumb. */
function VisibilityAndPublish({
  action: publish,
  title,
  body,
  submitLabel,
  pendingLabel,
  defaultVisibility,
}: {
  action: (state: CheckoutState, formData: FormData) => Promise<CheckoutState>;
  title: string;
  body: string;
  submitLabel: string;
  pendingLabel: string;
  defaultVisibility: Visibility;
}) {
  const [state, action, pending] = useActionState(catchFailure(publish, failed), { error: null });
  const [visibility, setVisibility] = useState<Visibility>(defaultVisibility);
  return (
    <Card className="flex flex-col gap-4">
      <div className="flex flex-col gap-1 rounded-2xl bg-mint px-4 py-3">
        <h2 className="text-2xl font-extrabold">{title}</h2>
        <p>{body}</p>
      </div>
      <form action={action} onSubmit={keepValues(action)} className="flex flex-col gap-4">
        <VisibilityChoice value={visibility} onChange={setVisibility} />
        {state.error ? (
          <p className="text-sm font-medium text-danger" role="alert">
            {state.error}
          </p>
        ) : null}
        <Button type="submit" disabled={pending}>
          {pending ? pendingLabel : submitLabel}
        </Button>
      </form>
    </Card>
  );
}
