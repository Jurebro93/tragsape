"use server";

import { redirect } from "next/navigation";
import { wizard } from "@/messages/hr/wizard";
import { getViewer } from "@/server/auth";
import { createCheckout, quoteCart } from "@/server/checkout/create";

export type CheckoutState = { error: string | null };

/** Rezultat provjere koda prije plaćanja. Iznosi su u centima i računa ih poslužitelj. */
export type PromoCheck =
  | { ok: true; code: string; subtotalCents: number; totalCents: number }
  | { ok: false; error: string };

const VISIBILITIES = ["public", "unlisted", "private"] as const;

/** Kupnja paketa za vlastiti spomen. Cijenu računa poslužitelj; obrazac šalje samo izbor. */
export async function startMemorialCheckoutAction(
  memorialId: string,
  cancelPath: string,
  _previous: CheckoutState,
  formData: FormData,
): Promise<CheckoutState> {
  const viewer = await getViewer();
  const productKey = formData.get("product") === "memorial_portrait" ? "memorial_portrait" : "memorial";
  const requested = String(formData.get("visibility") ?? "public");
  const visibility = VISIBILITIES.find((value) => value === requested) ?? "public";
  const promoCode = String(formData.get("promo") ?? "").trim() || null;
  if (formData.get("waiver") !== "on") {
    // Suglasnost o odricanju od prava na raskid traži se samo kad se nešto plaća. Kod koji pokriva
    // cijeli iznos ne otvara plaćanje, pa kvačica tada nije potrebna; iznos uvijek računa poslužitelj.
    const quote = promoCode
      ? await quoteCart({
          viewer,
          items: [{ kind: "memorial", productKey, memorialId, publish: true, visibility }],
          promoCode,
        })
      : null;
    if (!quote || !quote.ok || quote.quote.totalCents !== 0) {
      return { error: wizard.review.paid.waiverRequired };
    }
  }
  const result = await createCheckout({
    viewer,
    items: [{ kind: "memorial", productKey, memorialId, publish: true, visibility }],
    promoCode,
    waiverAccepted: true,
    cancelPath,
  });
  if (!result.ok) {
    return { error: result.message };
  }
  redirect(result.url);
}

/** Nadogradnja Memorijala na Memorijal + Portret. */
export async function startUpgradeCheckoutAction(
  memorialId: string,
  cancelPath: string,
  _previous: CheckoutState,
  formData: FormData,
): Promise<CheckoutState> {
  if (formData.get("waiver") !== "on") {
    return { error: wizard.review.paid.waiverRequired };
  }
  const viewer = await getViewer();
  const result = await createCheckout({
    viewer,
    items: [{ kind: "upgrade", memorialId }],
    promoCode: String(formData.get("promo") ?? "").trim() || null,
    waiverAccepted: true,
    cancelPath,
  });
  if (!result.ok) {
    return { error: result.message };
  }
  redirect(result.url);
}

/** Provjera koda prije slanja obrasca: kaže kupcu što kod daje, bez stvaranja narudžbe. */
export async function checkMemorialPromoAction(
  memorialId: string,
  product: string,
  code: string,
): Promise<PromoCheck> {
  const promoCode = code.trim();
  if (promoCode === "") {
    return { ok: false, error: wizard.review.paid.promoEmpty };
  }
  const productKey = product === "memorial_portrait" ? "memorial_portrait" : "memorial";
  const result = await quoteCart({
    viewer: await getViewer(),
    items: [{ kind: "memorial", productKey, memorialId, publish: true, visibility: "public" }],
    promoCode,
  });
  if (!result.ok) {
    return { ok: false, error: result.message };
  }
  if (!result.quote.promoApplied) {
    return { ok: false, error: wizard.review.paid.promoNoEffect };
  }
  return {
    ok: true,
    code: promoCode.toUpperCase(),
    subtotalCents: result.quote.subtotalCents,
    totalCents: result.quote.totalCents,
  };
}
