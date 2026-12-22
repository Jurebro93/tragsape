"use server";

import { updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { checkout } from "@/messages/hr/checkout";
import { common } from "@/messages/hr/common";
import { wizard } from "@/messages/hr/wizard";
import { getViewer } from "@/server/auth";
import { createCheckout, quoteCart } from "@/server/checkout/create";
import { MEADOW_TAG } from "@/server/meadow";
import { actionIpHash, withinRateLimit } from "@/server/public/visitor";
import { attachPublishEmail } from "@/server/publish-email";
import { createSessionClient } from "@/server/supabase/session";

export type CheckoutState = {
  error: string | null;
  /** Upisana adresa već ima račun: poslan je kod za prijavu. */
  existingEmail?: string;
};

/** Rezultat provjere koda prije plaćanja. Iznosi su u centima i računa ih poslužitelj. */
export type PromoCheck =
  | { ok: true; code: string; subtotalCents: number; totalCents: number }
  | { ok: false; error: string };

const VISIBILITIES = ["public", "unlisted", "private"] as const;

/**
 * Upisa koda po posjetitelju na sat, da se kodovi ne mogu pogađati. I plaćanje s kodom kaže vrijedi li
 * kod, pa troši isti brojač, ali uz višu granicu: tko je potrošio provjere, još može platiti.
 */
const PROMO_CHECKS_PER_HOUR = 30;
const PROMO_CHECKOUTS_PER_HOUR = 60;

async function promoAttemptAllowed(max: number): Promise<boolean> {
  return withinRateLimit(`kod:${await actionIpHash()}`, 3600, max);
}

/**
 * Bilježi da je vlasnik na pregledu otvorio karticu Memorijala (lijevak u adminu). Baza bilježi jednom
 * po spomenu i samo za vlastiti spomen; ništa se ne vraća i ništa se ne osvježava.
 */
export async function trackMemorialCardAction(memorialId: string): Promise<void> {
  if (!/^[0-9a-f-]{36}$/i.test(memorialId)) {
    return;
  }
  const supabase = await createSessionClient();
  await supabase.rpc("track_funnel", { p_name: "memorial_card_opened", p_memorial_id: memorialId });
}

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
  if (promoCode && !(await promoAttemptAllowed(PROMO_CHECKOUTS_PER_HOUR))) {
    return { error: checkout.errors.tooManyCodes };
  }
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
  // E-mail se upisuje uz plaćanje i potvrđuje poslije (odluka vlasnika 14. 12. 2026.).
  const attached = await attachPublishEmail(viewer, formData.get("email"), cancelPath);
  if (!attached.ok) {
    return "existing" in attached ? { error: null, existingEmail: attached.existing } : { error: attached.error };
  }
  // Lijevak: klik na Plati; bilježenje nikad ne smije zaustaviti plaćanje.
  try {
    await (await createSessionClient()).rpc("track_funnel", { p_name: "email_entered", p_memorial_id: memorialId });
  } catch {
    // ništa
  }
  // Pristanak na podsjetnike putuje s narudžbom: baza ga prije plaćenog paketa ne prima.
  const reminders = formData.get("reminders") === "on";
  const result = await createCheckout({
    viewer,
    items: [{ kind: "memorial", productKey, memorialId, publish: true, visibility, reminders }],
    promoCode,
    waiverAccepted: true,
    cancelPath,
    email: attached.email,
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
  const promoCode = String(formData.get("promo") ?? "").trim() || null;
  if (promoCode && !(await promoAttemptAllowed(PROMO_CHECKOUTS_PER_HOUR))) {
    return { error: checkout.errors.tooManyCodes };
  }
  const viewer = await getViewer();
  const result = await createCheckout({
    viewer,
    items: [{ kind: "upgrade", memorialId }],
    promoCode,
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
  if (!(await promoAttemptAllowed(PROMO_CHECKS_PER_HOUR))) {
    return { ok: false, error: checkout.errors.tooManyCodes };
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
    // Popust za sljedeći spomen već je u cijeni i nije manji od popusta s koda.
    const repeat = result.quote.lines[0]?.discountReason === "repeat";
    return { ok: false, error: repeat ? wizard.review.paid.promoRepeat : wizard.review.paid.promoNoEffect };
  }
  return {
    ok: true,
    code: promoCode.toUpperCase(),
    subtotalCents: result.quote.subtotalCents,
    totalCents: result.quote.totalCents,
  };
}

type SessionClient = Awaited<ReturnType<typeof createSessionClient>>;

/**
 * Objava spomena s plaćenim paketom. Vidljivost se postavlja prije objave, pa privatni spomen ni na
 * trenutak nije javan; ako se ne može postaviti, spomen se ne objavljuje. Uspjeh vodi na spomen.
 */
async function publishWithVisibility(
  supabase: SessionClient,
  memorialId: string,
  visibility: (typeof VISIBILITIES)[number],
): Promise<CheckoutState> {
  const { error: visibilityError } = await supabase.rpc("set_memorial_visibility", {
    p_id: memorialId,
    p_visibility: visibility,
  });
  if (visibilityError) {
    return { error: common.errors.generic };
  }
  const { data: slug, error } = await supabase.rpc("publish_memorial", { p_id: memorialId });
  if (error || !slug) {
    // Objava nije uspjela (npr. nema imena); paket ostaje na spomenu i korisnik je može ponoviti.
    const message = error?.message ?? "";
    return { error: message.includes("name_required") ? wizard.review.missingName : common.errors.generic };
  }
  updateTag(`memorial:${memorialId}`);
  updateTag(`memorial-slug:${slug}`);
  updateTag("sitemap");
  updateTag("livada");
  updateTag(MEADOW_TAG);
  redirect(`/spomen/${slug}?objavljeno=1`);
}

/**
 * Objava nacrta koji već ima plaćeni paket (poklon primijenjen na nacrt, spomen povučen s objave).
 * Ništa se ne naplaćuje; vlasnik bira samo tko smije vidjeti spomen.
 */
export async function publishPaidDraftAction(
  memorialId: string,
  _previous: CheckoutState,
  formData: FormData,
): Promise<CheckoutState> {
  const viewer = await getViewer();
  const visibility = VISIBILITIES.find((value) => value === formData.get("visibility"));
  if (!viewer || !visibility) {
    // Bez jasnog odabira se ne objavljuje: spomen je dotad mogao biti privatan.
    return { error: common.errors.generic };
  }
  const supabase = await createSessionClient();
  const { data: memorial } = await supabase
    .from("memorials")
    .select("owner_id, tier, status")
    .eq("id", memorialId)
    .maybeSingle();
  if (!memorial || memorial.owner_id !== viewer.id || memorial.tier === "free") {
    return { error: common.errors.generic };
  }
  if (memorial.status !== "draft") {
    return { error: memorial.status === "hidden" ? wizard.review.hidden : common.errors.generic };
  }
  return publishWithVisibility(supabase, memorialId, visibility);
}

/**
 * Primjena već plaćenog ili poklonjenog paketa na ovaj spomen i objava, uz vidljivost koju vlasnik
 * odabere. Baza provjerava da pravo pripada korisniku i da je spomen njegov i još besplatan.
 */
export async function applyPackageAndPublishAction(
  memorialId: string,
  entitlementId: string,
  _previous: CheckoutState,
  formData: FormData,
): Promise<CheckoutState> {
  const viewer = await getViewer();
  if (!viewer || viewer.isAnonymous) {
    return { error: wizard.review.email.body };
  }
  const requested = String(formData.get("visibility") ?? "public");
  const visibility = VISIBILITIES.find((value) => value === requested) ?? "public";
  const supabase = await createSessionClient();
  const { error: applyError } = await supabase.rpc("apply_entitlement", {
    p_entitlement_id: entitlementId,
    p_memorial_id: memorialId,
  });
  if (applyError) {
    return { error: common.errors.generic };
  }
  updateTag(`memorial:${memorialId}`);
  return publishWithVisibility(supabase, memorialId, visibility);
}
