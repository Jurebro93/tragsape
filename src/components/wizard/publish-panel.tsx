"use client";

import { useActionState, useState, useTransition } from "react";
import { keepValues } from "@/lib/keep-values";
import { applyEntitlementAndPublishAction, publishFreeAction } from "@/app/izradi/actions";
import { checkMemorialPromoAction, startMemorialCheckoutAction, type PromoCheck } from "@/app/izradi/checkout-actions";
import { EmailCodeForm } from "@/components/auth/email-code-form";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field, Input, Select } from "@/components/ui/field";
import { cn } from "@/lib/cn";
import { formatEuro } from "@/lib/format";
import { fill } from "@/lib/text";
import { common } from "@/messages/hr/common";
import { account } from "@/messages/hr/account";
import { gift } from "@/messages/hr/gift";
import { marketing } from "@/messages/hr/marketing";
import { wizard } from "@/messages/hr/wizard";

const text = wizard.review;

/** Cijene paketa u centima. `memorialPortrait` je null dok se taj paket ne prodaje. */
export type PackagePrices = {
  memorial: number;
  memorialPortrait: number | null;
  /** Bazne cijene istih paketa; ističu se uz cijenu. */
  base?: { memorial: number; memorialPortrait: number | null };
};

/**
 * Zadnji korak: potvrda e-maila ako je potrebna, zatim izbor između besplatne objave i
 * plaćenog paketa. Plaćanje dolazi tek ovdje, nakon pregleda, i bez ikakvog požurivanja.
 */
export function PublishPanel({
  memorialId,
  canPublish,
  prices,
  checkoutReady,
  allowFree = true,
  available = null,
}: {
  memorialId: string;
  canPublish: boolean;
  prices: PackagePrices | null;
  checkoutReady: boolean;
  /** Nadogradnja već objavljenog besplatnog spomena ne nudi ponovnu besplatnu objavu. */
  allowFree?: boolean;
  /** Već plaćen ili poklonjen paket koji čeka na računu. */
  available?: { id: string; tier: "memorial" | "portrait" } | null;
}) {
  const path = `/izradi/${memorialId}/pregled`;
  const [product, setProduct] = useState<"memorial" | "memorial_portrait">("memorial");
  const [freeState, freeAction, publishing] = useActionState(publishFreeAction.bind(null, memorialId), { error: null });
  const [paidState, paidAction, redirecting] = useActionState(
    startMemorialCheckoutAction.bind(null, memorialId, path),
    { error: null },
  );
  const [promo, setPromo] = useState("");
  const [promoCheck, setPromoCheck] = useState<PromoCheck | null>(null);
  const [checkingPromo, startPromoCheck] = useTransition();
  const promoFree = promoCheck?.ok === true && promoCheck.totalCents === 0;
  const productName = product === "memorial_portrait" ? text.paid.portrait : text.paid.memorial;

  function applyPromo() {
    startPromoCheck(async () => {
      setPromoCheck(await checkMemorialPromoAction(memorialId, product, promo));
    });
  }

  if (!canPublish) {
    return (
      <Card className="flex flex-col gap-4">
        <div className="flex flex-col gap-1.5">
          <h2 className="text-2xl font-extrabold">{text.email.title}</h2>
          <p className="text-plum-soft">{text.email.body}</p>
        </div>
        <EmailCodeForm next={path} sendLabel={text.email.send} />
      </Card>
    );
  }

  if (available) {
    return <AvailablePackage memorialId={memorialId} available={available} />;
  }

  const options: Array<{ key: "memorial" | "memorial_portrait"; name: string; body: string; price: number; base?: number }> = [];
  if (prices) {
    options.push({
      key: "memorial",
      name: text.paid.memorial,
      body: text.paid.memorialBody,
      price: prices.memorial,
      base: prices.base?.memorial,
    });
    if (prices.memorialPortrait !== null) {
      options.push({
        key: "memorial_portrait",
        name: text.paid.portrait,
        body: text.paid.portraitBody,
        price: prices.memorialPortrait,
        base: prices.base?.memorialPortrait ?? undefined,
      });
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <h2 className="text-[28px] font-extrabold">{text.choose}</h2>

      {allowFree ? (
        <Card className="flex flex-col gap-4">
          <div className="flex flex-col gap-1">
            <h3 className="text-xl font-extrabold">{text.free.name}</h3>
            <p className="text-plum-soft">{text.free.body}</p>
          </div>
          <form action={freeAction} className="flex flex-col gap-3">
            {freeState.error ? (
              <p className="text-sm font-medium text-danger" role="alert">
                {freeState.error}
              </p>
            ) : null}
            <Button type="submit" disabled={publishing}>
              {publishing ? text.free.publishing : text.free.action}
            </Button>
          </form>
        </Card>
      ) : null}

      <Card className="flex flex-col gap-4">
        <form action={paidAction} onSubmit={keepValues(paidAction)} className="flex flex-col gap-4">
          <fieldset className="flex flex-col gap-2.5">
            <legend className="sr-only">{text.choose}</legend>
            {options.map((option) => (
              <label
                key={option.key}
                className={cn(
                  "flex cursor-pointer items-start gap-3 rounded-2xl border-2 p-4",
                  product === option.key ? "border-teal bg-mint" : "border-line bg-white",
                )}
              >
                <input
                  type="radio"
                  name="product"
                  value={option.key}
                  checked={product === option.key}
                  onChange={() => {
                    setProduct(option.key);
                    setPromoCheck(null);
                  }}
                  className="mt-1 size-5 accent-teal"
                />
                <span className="flex flex-1 flex-col gap-0.5">
                  <span className="flex items-baseline justify-between gap-3">
                    <span className="font-display text-xl font-extrabold">{option.name}</span>
                    <span className="shrink-0 font-bold">{formatEuro(option.price)}</span>
                  </span>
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
          <p className="text-sm text-plum-soft">{text.paid.oneOff}</p>

          {checkoutReady && options.length > 0 ? (
            <>
              <Field label={text.paid.visibility} htmlFor="visibility">
                <Select id="visibility" name="visibility" defaultValue="public">
                  <option value="public">{text.paid.visibilityOptions.public}</option>
                  <option value="unlisted">{text.paid.visibilityOptions.unlisted}</option>
                  <option value="private">{text.paid.visibilityOptions.private}</option>
                </Select>
              </Field>
              <Field label={text.paid.promo} htmlFor="promo" optional>
                <div className="flex gap-2">
                  <Input
                    id="promo"
                    name="promo"
                    maxLength={40}
                    autoComplete="off"
                    autoCapitalize="characters"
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
              <div aria-live="polite">
                {promoCheck && !promoCheck.ok ? (
                  <p className="text-sm font-medium text-danger">{promoCheck.error}</p>
                ) : null}
                {promoCheck?.ok && !promoFree ? (
                  <p className="rounded-2xl bg-mint px-4 py-3 text-[15px] font-medium">
                    {fill(text.paid.promoDiscount, {
                      code: promoCheck.code,
                      product: productName,
                      before: formatEuro(promoCheck.subtotalCents),
                      after: formatEuro(promoCheck.totalCents),
                    })}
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
              {paidState.error ? (
                <p className="text-sm font-medium text-danger" role="alert">
                  {paidState.error}
                </p>
              ) : null}
              <Button type="submit" variant="secondary" disabled={redirecting || checkingPromo}>
                {promoFree
                  ? redirecting
                    ? text.paid.promoFree.publishing
                    : text.paid.promoFree.action
                  : redirecting
                    ? text.paid.redirecting
                    : text.paid.action}
              </Button>
            </>
          ) : (
            <p className="rounded-2xl bg-butter px-4 py-3 text-[15px] font-medium">{text.paid.notConfigured}</p>
          )}
        </form>
      </Card>
    </div>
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

/** Paket koji već čeka na računu (poklon ili ranije plaćen): primjena bez novog plaćanja. */
function AvailablePackage({
  memorialId,
  available,
}: {
  memorialId: string;
  available: { id: string; tier: "memorial" | "portrait" };
}) {
  const [state, action, pending] = useActionState(
    applyEntitlementAndPublishAction.bind(null, memorialId, available.id),
    { error: null },
  );
  return (
    <Card className="flex flex-col gap-4 bg-mint">
      <div className="flex flex-col gap-1">
        <h2 className="text-2xl font-extrabold">{gift.available.title}</h2>
        <p>{fill(gift.available.body, { tier: account.tier[available.tier] })}</p>
      </div>
      <form action={action} className="flex flex-col gap-3">
        {state.error ? (
          <p className="text-sm font-medium text-danger" role="alert">
            {state.error}
          </p>
        ) : null}
        <Button type="submit" disabled={pending}>
          {pending ? gift.available.applying : gift.available.apply}
        </Button>
      </form>
    </Card>
  );
}
