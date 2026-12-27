import { randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";
import type Stripe from "stripe";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

// Next u testovima ne radi, pa se osvježavanje predmemorije samo bilježi.
// Javni popisi (Livada, sitemap, slika za dijeljenje) čitaju se izravno, bez predmemorije.
vi.mock("next/cache", () => ({ revalidateTag: vi.fn(), cacheLife: vi.fn(), cacheTag: vi.fn() }));
// E-mail se ne šalje; provjerava se samo što bi bilo poslano.
vi.mock("@/server/email/send", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/server/email/send")>()),
  sendEmail: vi.fn(async () => true),
}));

// Poslužiteljske akcije čitaju prijavljenog korisnika i preusmjeravaju; u testu se oboje podmeće.
const actionViewer = vi.hoisted(() => ({ current: null as import("@/server/auth").Viewer | null }));
vi.mock("@/server/auth", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/server/auth")>()),
  getViewer: vi.fn(async () => actionViewer.current),
}));
// Zaglavlja zahtjeva za poslužiteljske akcije: adresa posjetitelja po kojoj se broje pokušaji.
const actionHeaders = vi.hoisted(() => ({ current: {} as Record<string, string> }));
vi.mock("next/headers", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/headers")>()),
  headers: vi.fn(async () => new Headers(actionHeaders.current)),
}));
vi.mock("next/navigation", () => ({
  redirect: vi.fn((url: string) => {
    throw new Error(`REDIRECT:${url}`);
  }),
}));

import { revalidateTag } from "next/cache";
import { startGestureCheckoutAction } from "@/app/gesta/actions";
import { checkMemorialPromoAction, startMemorialCheckoutAction } from "@/app/izradi/checkout-actions";
import { startGiftCheckoutAction } from "@/app/poklon/actions";
import { POST } from "@/app/api/stripe/webhook/route";
import sitemap from "@/app/sitemap";
import ShareImage from "@/app/spomen/[slug]/opengraph-image";
import { formatEuro } from "@/lib/format";
import { percentOf } from "@/lib/pricing";
import { wizard } from "@/messages/hr/wizard";
import type { Viewer } from "@/server/auth";
import { createCheckout, isCheckoutConfigured, quoteCart } from "@/server/checkout/create";
import { sendDueGifts } from "@/server/checkout/after-payment";
import { checkPendingOrders, sendDueOrderIssues } from "@/server/checkout/order-alerts";
import { sendDueReceipts, sendOrderReceipt } from "@/server/checkout/receipt";
import type { CheckoutItem } from "@/server/checkout/types";
import { sendEmail } from "@/server/email/send";
import { checkout } from "@/messages/hr/checkout";
import { gesture as gestureMessages } from "@/messages/hr/gesture";
import { randomIp, spendRateLimit } from "./helpers/public-routes";
import { dailyIpHash } from "@/server/public/visitor";
import { getPublicMemorialBySlug } from "@/server/memorials/access";
import { listLivada } from "@/server/memorials/livada";

/** Poruke s tim naslovom; obavijesti, dojave i potvrde idu istim putem. */
function mailsWithSubject(subject: string) {
  return vi.mocked(sendEmail).mock.calls.map(([input]) => input).filter((input) => input.subject.startsWith(subject));
}
const ownerNotices = () => mailsWithSubject(checkout.ownerNotice.heading);
const receipts = () => mailsWithSubject(checkout.receipt.subject);
import { getStripe } from "@/server/stripe/client";
import { createAdminClient } from "@/server/supabase/admin";
import { createAnonClient } from "@/server/supabase/anon";

// Lokalni Supabase iz .env.local; Stripe ključevi su izmišljeni jer se mreža prema Stripeu ne koristi.
process.loadEnvFile(fileURLToPath(new URL("../.env.local", import.meta.url)));
const WEBHOOK_SECRET = "whsec_test_dummy";
process.env.STRIPE_SECRET_KEY = "sk_test_dummy";
process.env.STRIPE_WEBHOOK_SECRET = WEBHOOK_SECRET;
process.env.HASH_SECRET ??= "testna-tajna-za-sazetke";
delete process.env.RESEND_API_KEY;

const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000").replace(/\/$/, "");
const DAY_MS = 24 * 60 * 60 * 1000;

const admin = createAdminClient();
const stripe = getStripe() as Stripe;
const sessionCreate = vi.spyOn(stripe.checkout.sessions, "create");
const sessionExpire = vi.spyOn(stripe.checkout.sessions, "expire");
const sessionRetrieve = vi.spyOn(stripe.checkout.sessions, "retrieve");
/** Trenutno poništavanje: prvi sljedeći posjet ne smije dobiti stranicu od prije plaćanja. */
const NOW = { expire: 0 };

const run = randomUUID().slice(0, 8);
const userIds: string[] = [];
const orderIds = new Set<string>();
const eventIds: string[] = [];
const promoIds: string[] = [];
const partnerIds: string[] = [];

let prices: Record<string, number> = {};
let repeatPct = 0;
let donationCents = 0;

let owner: Viewer;
let stranger: Viewer;

// ---------------------------------------------------------------------------------------------
// Pomoćne funkcije
// ---------------------------------------------------------------------------------------------

function must<T>(result: { data: T; error: { message: string } | null }): NonNullable<T> {
  if (result.error || result.data === null || result.data === undefined) {
    throw new Error(result.error?.message ?? "nema podataka");
  }
  return result.data;
}

async function createUser(label: string): Promise<Viewer> {
  const email = `placanje-${label}-${run}-${randomUUID().slice(0, 6)}@example.com`;
  const { data, error } = await admin.auth.admin.createUser({ email, password: randomUUID(), email_confirm: true });
  if (error || !data.user) {
    throw new Error(`korisnik nije stvoren: ${error?.message}`);
  }
  userIds.push(data.user.id);
  return { id: data.user.id, email, isAnonymous: false };
}

async function createMemorial(
  ownerId: string,
  overrides: { tier?: string; status?: string; visibility?: string; name?: string } = {},
): Promise<string> {
  const row = must(
    await admin
      .from("memorials")
      .insert({
        owner_id: ownerId,
        slug: `test-${run}-${randomUUID().slice(0, 8)}`,
        name: "Testni Reks",
        ...(overrides.status === "published" ? { published_at: new Date().toISOString() } : {}),
        ...overrides,
      })
      .select("id")
      .single(),
  );
  return row.id;
}

async function getMemorial(id: string) {
  return must(
    await admin.from("memorials").select("id, tier, status, visibility, slug, published_at").eq("id", id).single(),
  );
}

async function getOrder(id: string) {
  const order = must(
    await admin
      .from("orders")
      .select(
        "id, user_id, email, status, currency, subtotal_cents, discount_cents, total_cents, promo_code_id, stripe_checkout_session_id, stripe_payment_intent_id, withdrawal_waiver_at, attribution, paid_at, refunded_at",
      )
      .eq("id", id)
      .single(),
  );
  const lines = must(
    await admin
      .from("order_lines")
      .select("id, position, kind, product_key, memorial_id, unit_amount_cents, discount_cents, total_cents, discount_reason, meta")
      .eq("order_id", id)
      .order("position"),
  );
  return { ...order, lines };
}

async function entitlementsOf(orderId: string) {
  const { lines } = await getOrder(orderId);
  return must(
    await admin
      .from("entitlements")
      .select("id, order_line_id, tier, owner_id, memorial_id, status")
      .in(
        "order_line_id",
        lines.map((line) => line.id),
      ),
  );
}

async function donationsOf(orderId: string) {
  const { lines } = await getOrder(orderId);
  return must(
    await admin
      .from("donation_entries")
      .select("order_line_id, amount_cents, status")
      .in(
        "order_line_id",
        lines.map((line) => line.id),
      ),
  );
}

async function ordersOfUser(userId: string): Promise<number> {
  const { count, error } = await admin.from("orders").select("id", { count: "exact", head: true }).eq("user_id", userId);
  if (error) {
    throw new Error(error.message);
  }
  return count ?? 0;
}

type CheckoutExtra = { promoCode?: string | null; waiverAccepted?: boolean; cancelPath?: string; email?: string | null };

function startCheckout(viewer: Viewer | null, items: CheckoutItem[], extra: CheckoutExtra = {}) {
  return createCheckout({
    viewer,
    items,
    promoCode: extra.promoCode ?? null,
    waiverAccepted: extra.waiverAccepted ?? true,
    cancelPath: extra.cancelPath ?? "/cjenik",
    email: extra.email ?? null,
  });
}

/** Stvara narudžbu koja ide na Stripe i vraća je zajedno s onim što je Stripeu poslano. */
async function placeOrder(viewer: Viewer | null, items: CheckoutItem[], extra: CheckoutExtra = {}) {
  const callsBefore = sessionCreate.mock.calls.length;
  const result = await startCheckout(viewer, items, extra);
  if (!result.ok) {
    throw new Error(`narudžba nije stvorena: ${result.error} (${result.message})`);
  }
  expect(sessionCreate.mock.calls.length).toBe(callsBefore + 1);
  const params = sessionCreate.mock.calls[callsBefore][0] as Stripe.Checkout.SessionCreateParams;
  const orderId = String(params.metadata?.order_id);
  orderIds.add(orderId);
  return { url: result.url, params, order: await getOrder(orderId) };
}

function paymentIntentId(): string {
  return `pi_test_${randomUUID().replaceAll("-", "")}`;
}

function paidSession(
  order: { id: string; total_cents: number; stripe_checkout_session_id: string | null },
  overrides: Record<string, unknown> = {},
) {
  return {
    id: order.stripe_checkout_session_id,
    object: "checkout.session",
    mode: "payment",
    status: "complete",
    payment_status: "paid",
    amount_total: order.total_cents,
    currency: "eur",
    payment_intent: paymentIntentId(),
    client_reference_id: order.id,
    metadata: { order_id: order.id },
    customer_email: null,
    customer_details: { email: "kupac-sa-stripea@example.com" },
    ...overrides,
  };
}

type Delivery = { id?: string; type: string; object: Record<string, unknown>; signature?: string | null };

/** Šalje webhooku događaj potpisan kao da ga je poslao Stripe. */
async function deliver(event: Delivery): Promise<{ id: string; response: Response }> {
  const id = event.id ?? `evt_test_${randomUUID().replaceAll("-", "")}`;
  eventIds.push(id);
  const payload = JSON.stringify({
    id,
    object: "event",
    api_version: "2026-11-18.endive",
    created: Math.floor(Date.now() / 1000),
    livemode: false,
    pending_webhooks: 1,
    request: null,
    type: event.type,
    data: { object: event.object },
  });
  const signature =
    event.signature === undefined
      ? stripe.webhooks.generateTestHeaderString({ payload, secret: WEBHOOK_SECRET })
      : event.signature;
  const headers = new Headers({ "content-type": "application/json" });
  if (signature !== null) {
    headers.set("stripe-signature", signature);
  }
  const response = await POST(
    new Request("http://localhost/api/stripe/webhook", { method: "POST", headers, body: payload }),
  );
  return { id, response };
}

async function pay(order: { id: string; total_cents: number; stripe_checkout_session_id: string | null }) {
  const session = paidSession(order);
  const { id, response } = await deliver({ type: "checkout.session.completed", object: session });
  expect(response.status).toBe(200);
  return { eventId: id, paymentIntent: session.payment_intent };
}

async function storedEvent(id: string) {
  const { data, error } = await admin
    .from("stripe_events")
    .select("event_id, type, processed_at, error")
    .eq("event_id", id)
    .maybeSingle();
  if (error) {
    throw new Error(error.message);
  }
  return data;
}

async function createPromo(values: {
  discount_type: "percent" | "fixed";
  discount_value: number;
  applies_to?: string[];
  max_redemptions?: number | null;
  redeemed_count?: number;
  valid_to?: string | null;
  active?: boolean;
  partner_id?: string;
}): Promise<{ id: string; code: string }> {
  const code = `TEST${randomUUID().replaceAll("-", "").slice(0, 12).toUpperCase()}`;
  const row = must(
    await admin
      .from("promo_codes")
      .insert({ code, kind: values.partner_id ? "partner" : "promo", ...values })
      .select("id")
      .single(),
  );
  promoIds.push(row.id);
  return { id: row.id, code };
}

async function redeemedCount(promoId: string): Promise<number> {
  return must(await admin.from("promo_codes").select("redeemed_count").eq("id", promoId).single()).redeemed_count;
}

const memorialItem = (memorialId: string, overrides: Partial<Extract<CheckoutItem, { kind: "memorial" }>> = {}) =>
  ({ kind: "memorial", productKey: "memorial", memorialId, publish: true, ...overrides }) satisfies CheckoutItem;

// ---------------------------------------------------------------------------------------------

beforeAll(async () => {
  expect(isCheckoutConfigured()).toBe(true);
  // Portret je u bazi isključen dok se ne izgradi; ovdje se ispituje i njegova naplata.
  must(
    await admin
      .from("products")
      .update({ active: true })
      .in("key", ["memorial_portrait", "upgrade_portrait"])
      .select("key"),
  );
  const products = must(await admin.from("products").select("key, unit_amount_cents"));
  prices = Object.fromEntries(products.map((product) => [product.key, product.unit_amount_cents]));
  const settings = must(
    await admin.from("settings").select("repeat_discount_pct, donation_per_memorial_cents").single(),
  );
  repeatPct = settings.repeat_discount_pct;
  donationCents = settings.donation_per_memorial_cents;
  owner = await createUser("vlasnik");
  stranger = await createUser("stranac");
});

beforeEach(() => {
  sessionCreate.mockReset();
  sessionExpire.mockReset();
  sessionExpire.mockResolvedValue({} as never);
  sessionRetrieve.mockReset();
  actionHeaders.current = { "x-forwarded-for": randomIp() };
  sessionCreate.mockImplementation((() =>
    Promise.resolve({
      id: `cs_test_${randomUUID().replaceAll("-", "")}`,
      url: `https://checkout.stripe.test/c/pay/${randomUUID()}`,
    })) as never);
  vi.mocked(revalidateTag).mockClear();
  vi.mocked(sendEmail).mockClear();
});

afterAll(async () => {
  await admin.from("products").update({ active: false }).in("key", ["memorial_portrait", "upgrade_portrait"]);
  // Narudžbe preživljavaju brisanje korisnika (user_id postaje prazan), pa se čiste izričito,
  // redom koji poštuje strane ključeve. Inače bi testne donacije ostale u javnom zbroju.
  if (userIds.length > 0) {
    const { data } = await admin.from("orders").select("id").in("user_id", userIds);
    for (const row of data ?? []) {
      orderIds.add(row.id);
    }
  }
  const ids = Array.from(orderIds);
  if (ids.length > 0) {
    const { data: lines } = await admin.from("order_lines").select("id").in("order_id", ids);
    const lineIds = (lines ?? []).map((line) => line.id);
    if (lineIds.length > 0) {
      await admin.from("gifts").delete().in("order_line_id", lineIds);
      await admin.from("donation_entries").delete().in("order_line_id", lineIds);
      await admin.from("gestures").delete().in("order_line_id", lineIds);
      await admin.from("entitlements").delete().in("order_line_id", lineIds);
    }
    await admin.from("partner_commissions").delete().in("order_id", ids);
    await admin.from("orders").delete().in("id", ids);
    // U dijelovima: popis svih ključeva ne stane u adresu jednog upita.
    const keys = ids.flatMap((id) => [`potvrda:${id}`, `stripe-placeno:${id}`]);
    for (let from = 0; from < keys.length; from += 40) {
      await admin.from("service_notices").delete().in("key", keys.slice(from, from + 40));
    }
  }
  if (promoIds.length > 0) {
    await admin.from("promo_codes").delete().in("id", promoIds);
  }
  if (partnerIds.length > 0) {
    await admin.from("partners").delete().in("id", partnerIds);
  }
  if (eventIds.length > 0) {
    await admin.from("stripe_events").delete().in("event_id", eventIds);
    await admin.from("service_notices").delete().in("key", eventIds.map((id) => `stripe-dogadaj:${id}`));
  }
  for (const id of userIds) {
    await admin.auth.admin.deleteUser(id);
  }
});

// ---------------------------------------------------------------------------------------------

describe("stvaranje narudžbe", () => {
  it("sprema cijene koje je izračunao poslužitelj i s istim iznosom otvara Stripe Checkout", async () => {
    const buyer = await createUser("prvi");
    const memorialId = await createMemorial(buyer.id);
    const { url, params, order } = await placeOrder(
      buyer,
      [memorialItem(memorialId, { productKey: "memorial_portrait", visibility: "unlisted" })],
      { cancelPath: "/izradi/nesto/pregled?korak=3" },
    );
    const price = prices.memorial_portrait;

    expect(url).toMatch(/^https:\/\/checkout\.stripe\.test\//);
    expect(order).toMatchObject({
      user_id: buyer.id,
      email: buyer.email,
      status: "pending",
      currency: "eur",
      subtotal_cents: price,
      discount_cents: 0,
      total_cents: price,
      promo_code_id: null,
      paid_at: null,
    });
    expect(order.stripe_checkout_session_id).toMatch(/^cs_test_/);
    expect(Math.abs(Date.now() - new Date(String(order.withdrawal_waiver_at)).getTime())).toBeLessThan(60_000);
    expect(order.lines).toHaveLength(1);
    expect(order.lines[0]).toMatchObject({
      position: 0,
      kind: "memorial",
      product_key: "memorial_portrait",
      memorial_id: memorialId,
      unit_amount_cents: price,
      discount_cents: 0,
      total_cents: price,
      discount_reason: null,
      meta: { publish: true, visibility: "unlisted" },
    });

    expect(params).toMatchObject({
      mode: "payment",
      locale: "hr",
      client_reference_id: order.id,
      customer_email: buyer.email,
      metadata: { order_id: order.id },
      payment_intent_data: { metadata: { order_id: order.id } },
      success_url: `${SITE_URL}/naplata/uspjeh?n=${order.id}`,
      cancel_url: `${SITE_URL}/izradi/nesto/pregled?korak=3`,
    });
    expect(params.line_items).toEqual([
      {
        quantity: 1,
        price_data: { currency: "eur", unit_amount: price, product_data: { name: "Memorijal + Portret" } },
      },
    ]);

    // Prije webhooka se ništa ne ispunjava.
    expect(await getMemorial(memorialId)).toMatchObject({ tier: "free", status: "draft" });
    expect(await entitlementsOf(order.id)).toHaveLength(0);
  });

  it("iznos koji pošalje klijent tipom nije moguć, a podmetnut se zanemaruje", async () => {
    const buyer = await createUser("podmetanje");
    const memorialId = await createMemorial(buyer.id);
    const typed: CheckoutItem[] = [
      {
        kind: "memorial",
        productKey: "memorial",
        memorialId,
        publish: false,
        // @ts-expect-error Iznos nije dio tipa: klijent ga ne može poslati.
        unitAmountCents: 1,
      },
    ];
    const forged = [
      { ...typed[0], totalCents: 1, discountCents: 1899, amount: 1, price: 0, meta: { publish: true, total_cents: 1 } },
    ] as unknown as CheckoutItem[];

    const { params, order } = await placeOrder(buyer, forged);

    expect(order).toMatchObject({ subtotal_cents: prices.memorial, discount_cents: 0, total_cents: prices.memorial });
    expect(order.lines[0]).toMatchObject({
      unit_amount_cents: prices.memorial,
      discount_cents: 0,
      total_cents: prices.memorial,
    });
    expect(order.lines[0].meta).toEqual({ publish: false });
    expect(params.line_items?.[0].price_data?.unit_amount).toBe(prices.memorial);
  });

  it("odbija kupnju bez pristanka na početak isporuke", async () => {
    const memorialId = await createMemorial(owner.id);
    const before = await ordersOfUser(owner.id);
    const result = await startCheckout(owner, [memorialItem(memorialId)], { waiverAccepted: false });
    expect(result).toMatchObject({ ok: false, error: "waiver_required" });
    expect(sessionCreate).not.toHaveBeenCalled();
    expect(await ordersOfUser(owner.id)).toBe(before);
  });

  it("anonimni posjetitelj i posjetitelj bez sesije ne mogu kupiti memorijal", async () => {
    const memorialId = await createMemorial(owner.id);
    const anonymous: Viewer = { id: owner.id, email: null, isAnonymous: true };
    const before = await ordersOfUser(owner.id);

    expect(await startCheckout(anonymous, [memorialItem(memorialId)])).toMatchObject({ ok: false, error: "not_allowed" });
    expect(await startCheckout(null, [memorialItem(memorialId)])).toMatchObject({ ok: false, error: "not_allowed" });
    expect(await startCheckout(anonymous, [{ kind: "upgrade", memorialId }])).toMatchObject({
      ok: false,
      error: "not_allowed",
    });
    expect(
      await startCheckout(anonymous, [{ kind: "gift", productKey: "memorial", recipientEmail: "netko@example.com" }]),
    ).toMatchObject({ ok: false, error: "not_allowed" });
    expect(sessionCreate).not.toHaveBeenCalled();
    expect(await ordersOfUser(owner.id)).toBe(before);
  });

  it("anonimni vlasnik nacrta s upisanim e-mailom kupuje paket za svoj spomen, ali ne i tuđi ni nadogradnju", async () => {
    // Odluka vlasnika 14. 12. 2026.: e-mail se upisuje uz plaćanje i potvrđuje poslije.
    const memorialId = await createMemorial(owner.id);
    const foreign = await createMemorial(stranger.id);
    const anonymous: Viewer = { id: owner.id, email: null, isAnonymous: true };
    const email = "Novi.Kupac@Example.com";

    const result = await startCheckout(anonymous, [memorialItem(memorialId)], { email });
    expect(result).toMatchObject({ ok: true });
    expect(sessionCreate).toHaveBeenCalledTimes(1);
    const params = sessionCreate.mock.calls[0][0] as Stripe.Checkout.SessionCreateParams;
    expect(params.customer_email).toBe("novi.kupac@example.com");
    const orderId = params.metadata?.order_id as string;
    orderIds.add(orderId);
    expect(await getOrder(orderId)).toMatchObject({ user_id: owner.id, email: "novi.kupac@example.com", status: "pending" });

    sessionCreate.mockClear();
    expect(await startCheckout(anonymous, [memorialItem(foreign)], { email })).toMatchObject({ ok: false, error: "not_allowed" });
    expect(await startCheckout(anonymous, [{ kind: "upgrade", memorialId }], { email })).toMatchObject({ ok: false, error: "not_allowed" });
    expect(sessionCreate).not.toHaveBeenCalled();
  });

  it("poklon se kupuje bez računa, uz upisanu adresu kupca; bez nje ne", async () => {
    // Odluka vlasnika 27. 12. 2026.: prijava prije poklona je maknuta.
    const buyer = await createUser("kupac-poklona");
    const anonymous: Viewer = { id: buyer.id, email: null, isAnonymous: true };
    const item = { kind: "gift" as const, productKey: "memorial" as const, recipientEmail: "primatelj.bez.racuna@example.com", buyerName: "Marko" };

    expect(await startCheckout(anonymous, [item])).toMatchObject({ ok: false, error: "not_allowed" });
    expect(await startCheckout(null, [item], { email: "marko@example.com" })).toMatchObject({ ok: false, error: "not_allowed" });
    expect(sessionCreate).not.toHaveBeenCalled();

    expect(await startCheckout(anonymous, [item], { email: " Marko@Example.com " })).toMatchObject({ ok: true });
    const params = sessionCreate.mock.calls[0][0] as Stripe.Checkout.SessionCreateParams;
    expect(params.customer_email).toBe("marko@example.com");
    expect(params.line_items?.[0]?.price_data?.unit_amount).toBe(prices.memorial);
    const orderId = params.metadata?.order_id as string;
    orderIds.add(orderId);
    expect(await getOrder(orderId)).toMatchObject({ user_id: buyer.id, email: "marko@example.com", status: "pending", total_cents: prices.memorial });
    // Dok nije plaćeno, primatelj ne dobiva ništa.
    expect(vi.mocked(sendEmail).mock.calls.filter(([input]) => input.to === item.recipientEmail)).toHaveLength(0);
  });

  it("odbija kupnju za tuđi memorijal", async () => {
    const foreignFree = await createMemorial(stranger.id);
    const foreignPaid = await createMemorial(stranger.id, { tier: "memorial" });
    const before = await ordersOfUser(owner.id);

    expect(await startCheckout(owner, [memorialItem(foreignFree)])).toMatchObject({ ok: false, error: "not_allowed" });
    expect(await startCheckout(owner, [{ kind: "upgrade", memorialId: foreignPaid }])).toMatchObject({
      ok: false,
      error: "not_allowed",
    });
    expect(await startCheckout(owner, [memorialItem(randomUUID())])).toMatchObject({ ok: false, error: "not_allowed" });
    expect(sessionCreate).not.toHaveBeenCalled();
    expect(await ordersOfUser(owner.id)).toBe(before);
    expect(await getMemorial(foreignFree)).toMatchObject({ tier: "free", status: "draft" });
  });

  it("paket traži besplatan memorijal, nadogradnja Memorijal, a isti memorijal ne ide dvaput", async () => {
    const free = await createMemorial(owner.id);
    const paid = await createMemorial(owner.id, { tier: "memorial" });
    const unnamed = await createMemorial(owner.id, { name: "" });

    expect(await startCheckout(owner, [memorialItem(paid)])).toMatchObject({ ok: false, error: "invalid" });
    expect(await startCheckout(owner, [{ kind: "upgrade", memorialId: free }])).toMatchObject({
      ok: false,
      error: "invalid",
    });
    expect(
      await startCheckout(owner, [memorialItem(free), memorialItem(free, { productKey: "memorial_portrait" })]),
    ).toMatchObject({ ok: false, error: "invalid" });
    // Objava bez imena srušila bi ispunjenje nakon plaćanja.
    expect(await startCheckout(owner, [memorialItem(unnamed)])).toMatchObject({ ok: false, error: "invalid" });
    expect(await startCheckout(owner, [])).toMatchObject({ ok: false, error: "invalid" });
    expect(
      await startCheckout(owner, [{ kind: "memorial", productKey: "gesture_7d", memorialId: free, publish: true }] as never),
    ).toMatchObject({ ok: false, error: "invalid" });
    expect(sessionCreate).not.toHaveBeenCalled();
  });

  it("popust za ponovnu kupnju vrijedi za vlastiti memorijal, ne za poklon, i ne zbraja se s kodom", async () => {
    const buyer = await createUser("ponovni");
    const first = await createMemorial(buyer.id, { tier: "memorial" });
    const second = await createMemorial(buyer.id);
    const weaker = await createPromo({ discount_type: "percent", discount_value: 10 });

    const { order } = await placeOrder(
      buyer,
      [
        memorialItem(second),
        { kind: "upgrade", memorialId: first },
        { kind: "gift", productKey: "memorial", recipientEmail: "prijatelj@example.com" },
      ],
      { promoCode: weaker.code },
    );

    const memorialDiscount = percentOf(prices.memorial, repeatPct);
    const giftDiscount = percentOf(prices.memorial, 10);
    expect(order.lines.map((line) => [line.kind, line.discount_cents, line.discount_reason])).toEqual([
      // Drugi plaćeni memorijal postoji (prvi), pa vrijedi veći popust: ponovna kupnja.
      ["memorial", memorialDiscount, "repeat"],
      // Za nadogradnju prvoga „drugi" plaćeni memorijal ne postoji.
      ["upgrade", 0, null],
      // Poklon nikad ne dobiva popust za ponovnu kupnju, ali kod za njega vrijedi.
      ["gift", giftDiscount, "promo"],
    ]);
    expect(order.discount_cents).toBe(memorialDiscount + giftDiscount);
    expect(order.total_cents).toBe(order.subtotal_cents - order.discount_cents);
    expect(order.promo_code_id).toBe(weaker.id);

    // Kad kod ne pobijedi ni na jednoj stavci, ne veže se uz narudžbu.
    const third = await createMemorial(buyer.id);
    const alone = await placeOrder(buyer, [memorialItem(third)], { promoCode: weaker.code });
    expect(alone.order.lines[0]).toMatchObject({ discount_cents: memorialDiscount, discount_reason: "repeat" });
    expect(alone.order.promo_code_id).toBeNull();
  });

  it("odbija kod koji ne vrijedi, a putanju izvan stranice zamjenjuje zadanom", async () => {
    const memorialId = await createMemorial(owner.id);
    const expired = await createPromo({
      discount_type: "percent",
      discount_value: 20,
      valid_to: new Date(Date.now() - DAY_MS).toISOString(),
    });
    const spent = await createPromo({ discount_type: "percent", discount_value: 20, max_redemptions: 1, redeemed_count: 1 });
    const inactive = await createPromo({ discount_type: "percent", discount_value: 20, active: false });
    const gesturesOnly = await createPromo({ discount_type: "percent", discount_value: 20, applies_to: ["gesture_7d"] });

    for (const promoCode of ["NEPOSTOJI-123", expired.code, spent.code, inactive.code, gesturesOnly.code]) {
      expect(await startCheckout(owner, [memorialItem(memorialId)], { promoCode })).toMatchObject({
        ok: false,
        error: "promo_invalid",
      });
    }
    expect(sessionCreate).not.toHaveBeenCalled();

    for (const cancelPath of ["https://zlo.example/x", "//zlo.example/x", "/\\zlo.example"]) {
      const { params } = await placeOrder(owner, [memorialItem(memorialId)], { cancelPath });
      expect(params.cancel_url).toBe(`${SITE_URL}/naplata/odustanak`);
    }
  });

  it("quoteCart računa cijenu bez stvaranja narudžbe", async () => {
    const buyer = await createUser("ponuda");
    const memorialId = await createMemorial(buyer.id);
    const code = await createPromo({ discount_type: "fixed", discount_value: 400 });

    const result = await quoteCart({ viewer: buyer, items: [memorialItem(memorialId)], promoCode: code.code.toLowerCase() });

    expect(result).toMatchObject({
      ok: true,
      quote: {
        subtotalCents: prices.memorial,
        discountCents: 400,
        totalCents: prices.memorial - 400,
        promoApplied: true,
      },
    });
    expect(await ordersOfUser(buyer.id)).toBe(0);
    expect(sessionCreate).not.toHaveBeenCalled();
  });

  it("bez Stripe ključeva vraća jasan odgovor i ništa ne stvara", async () => {
    const memorialId = await createMemorial(owner.id);
    const before = await ordersOfUser(owner.id);
    process.env.STRIPE_SECRET_KEY = "";
    try {
      expect(isCheckoutConfigured()).toBe(false);
      expect(await startCheckout(owner, [memorialItem(memorialId)])).toMatchObject({ ok: false, error: "not_configured" });
      const { response } = await deliver({ type: "checkout.session.completed", object: {}, signature: "t=1,v1=x" });
      expect(response.status).toBe(503);
    } finally {
      process.env.STRIPE_SECRET_KEY = "sk_test_dummy";
    }
    process.env.STRIPE_WEBHOOK_SECRET = "";
    try {
      expect(await startCheckout(owner, [memorialItem(memorialId)])).toMatchObject({ ok: false, error: "not_configured" });
    } finally {
      process.env.STRIPE_WEBHOOK_SECRET = WEBHOOK_SECRET;
    }
    expect(await ordersOfUser(owner.id)).toBe(before);
    expect(sessionCreate).not.toHaveBeenCalled();
  });

  it("ako Stripe ne otvori sesiju, narudžba se zatvara i kupac dobiva mirnu poruku", async () => {
    const memorialId = await createMemorial(owner.id);
    sessionCreate.mockImplementation((() => Promise.reject(new Error("Stripe ne radi"))) as never);
    const silenced = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const result = await startCheckout(owner, [memorialItem(memorialId)]);
      expect(result).toMatchObject({ ok: false, error: "failed" });
    } finally {
      silenced.mockRestore();
    }
    const orderId = String((sessionCreate.mock.calls[0][0] as Stripe.Checkout.SessionCreateParams).metadata?.order_id);
    orderIds.add(orderId);
    expect(await getOrder(orderId)).toMatchObject({ status: "failed", stripe_checkout_session_id: null });
  });
});

// ---------------------------------------------------------------------------------------------

describe("webhook: potpis i idempotentnost", () => {
  it("odbija neispravan ili izostavljen potpis s 400 i ništa ne mijenja", async () => {
    const memorialId = await createMemorial(owner.id);
    const { order } = await placeOrder(owner, [memorialItem(memorialId)]);
    const session = paidSession(order);
    const forgedPayloadSignature = stripe.webhooks.generateTestHeaderString({
      payload: JSON.stringify({ sasvim: "drugo tijelo" }),
      secret: WEBHOOK_SECRET,
    });

    const attempts = [
      await deliver({ type: "checkout.session.completed", object: session, signature: null }),
      await deliver({ type: "checkout.session.completed", object: session, signature: "t=1,v1=nije-potpis" }),
      await deliver({ type: "checkout.session.completed", object: session, signature: forgedPayloadSignature }),
    ];

    for (const attempt of attempts) {
      expect(attempt.response.status).toBe(400);
      expect(await storedEvent(attempt.id)).toBeNull();
    }
    expect(await getOrder(order.id)).toMatchObject({ status: "pending", paid_at: null, stripe_payment_intent_id: null });
    expect(await getMemorial(memorialId)).toMatchObject({ tier: "free", status: "draft" });
    expect(await entitlementsOf(order.id)).toHaveLength(0);
    expect(revalidateTag).not.toHaveBeenCalled();
  });

  it("potpisan checkout.session.completed ispunjava narudžbu: paket, objava, pravo i donacija", async () => {
    const memorialId = await createMemorial(owner.id);
    const { order } = await placeOrder(owner, [
      memorialItem(memorialId, { productKey: "memorial_portrait", publish: true, visibility: "unlisted" }),
    ]);

    const { eventId, paymentIntent } = await pay(order);

    const paid = await getOrder(order.id);
    expect(paid).toMatchObject({
      status: "paid",
      stripe_payment_intent_id: paymentIntent,
      email: "kupac-sa-stripea@example.com",
    });
    expect(paid.paid_at).not.toBeNull();

    const memorial = await getMemorial(memorialId);
    expect(memorial).toMatchObject({ tier: "portrait", status: "published", visibility: "unlisted" });
    expect(memorial.published_at).not.toBeNull();
    expect(memorial.slug).toMatch(/^testni-reks-[0-9a-f]{6}$/);

    expect(await entitlementsOf(order.id)).toEqual([
      expect.objectContaining({ tier: "portrait", owner_id: owner.id, memorial_id: memorialId, status: "applied" }),
    ]);
    expect(donationCents).toBe(100);
    expect(await donationsOf(order.id)).toEqual([
      { order_line_id: paid.lines[0].id, amount_cents: 100, status: "accrued" },
    ]);

    const event = await storedEvent(eventId);
    expect(event).toMatchObject({ type: "checkout.session.completed", error: null });
    expect(event?.processed_at).not.toBeNull();
    expect(revalidateTag).toHaveBeenCalledWith(`memorial:${memorialId}`, NOW);
    expect(revalidateTag).toHaveBeenCalledWith("donations", "max");

    // Vlasnik servisa dobiva jednu obavijest s iznosom, stavkom i adresom kupca.
    const notices = ownerNotices();
    expect(notices).toHaveLength(1);
    expect(notices[0].subject).toContain(formatEuro(paid.total_cents));
    for (const body of [notices[0].text, notices[0].html]) {
      expect(body).toContain("Memorijal + Portret");
      expect(body).toContain("kupac-sa-stripea@example.com");
      expect(body).toContain(`${SITE_URL}/admin/narudzbe`);
    }
  });

  it("isti događaj isporučen dvaput ispunjava jednom, kao i drugi događaj za istu sesiju", async () => {
    const buyer = await createUser("dvaput");
    const memorialId = await createMemorial(buyer.id);
    const code = await createPromo({ discount_type: "percent", discount_value: 10 });
    const { order } = await placeOrder(buyer, [memorialItem(memorialId, { publish: false })], { promoCode: code.code });
    const session = paidSession(order);
    const eventId = `evt_test_${randomUUID().replaceAll("-", "")}`;

    vi.mocked(sendEmail).mockClear();
    const first = await deliver({ id: eventId, type: "checkout.session.completed", object: session });
    const slug = (await getMemorial(memorialId)).slug;
    vi.mocked(revalidateTag).mockClear();
    const second = await deliver({ id: eventId, type: "checkout.session.completed", object: session });
    const other = await deliver({ type: "checkout.session.async_payment_succeeded", object: session });

    expect([first.response.status, second.response.status, other.response.status]).toEqual([200, 200, 200]);
    expect(await getOrder(order.id)).toMatchObject({ status: "paid", stripe_payment_intent_id: session.payment_intent });
    expect(await entitlementsOf(order.id)).toHaveLength(1);
    expect(await donationsOf(order.id)).toHaveLength(1);
    expect(await redeemedCount(code.id)).toBe(1);
    // publish je bio false: paket je primijenjen, a nacrt je ostao nacrt.
    expect(await getMemorial(memorialId)).toMatchObject({ tier: "memorial", status: "draft", slug });
    // Ponovljena isporuka smije samo osvježiti predmemoriju (ako je prvi pokušaj prekinut prije toga).
    expect(revalidateTag).toHaveBeenCalledWith(`memorial:${memorialId}`, NOW);
    // Obavijest o plaćenoj narudžbi stiže jednom, s kodom koji je dao popust.
    const notices = ownerNotices();
    expect(notices).toHaveLength(1);
    expect(notices[0].text).toContain(`kod ${code.code}`);
  });

  it("dvije plaćene narudžbe za isti spomen: druga ne puca, kupac dobiva pravo za drugi spomen", async () => {
    const buyer = await createUser("dvije-narudzbe");
    const memorialId = await createMemorial(buyer.id);
    const first = await placeOrder(buyer, [memorialItem(memorialId, { publish: false })]);
    const second = await placeOrder(buyer, [memorialItem(memorialId, { publish: false })]);

    const a = await deliver({ type: "checkout.session.completed", object: paidSession(first.order) });
    const b = await deliver({ type: "checkout.session.completed", object: paidSession(second.order) });

    expect([a.response.status, b.response.status]).toEqual([200, 200]);
    expect(await getOrder(second.order.id)).toMatchObject({ status: "paid" });
    expect(await entitlementsOf(first.order.id)).toEqual([
      expect.objectContaining({ memorial_id: memorialId, status: "applied" }),
    ]);
    expect(await entitlementsOf(second.order.id)).toEqual([
      expect.objectContaining({ memorial_id: null, owner_id: buyer.id, status: "available" }),
    ]);
    // Slučaj je zabilježen uz događaj, da ga admin vidi.
    const event = await storedEvent(b.id);
    expect(event?.error).toContain("memorial_not_free");
    expect(event?.processed_at).not.toBeNull();
  });

  it("plaćanje ne vraća na objavu spomen koji je admin u međuvremenu sakrio", async () => {
    const buyer = await createUser("skriven");
    const memorialId = await createMemorial(buyer.id);
    const { order } = await placeOrder(buyer, [memorialItem(memorialId, { publish: true })]);
    must(await admin.from("memorials").update({ status: "hidden" }).eq("id", memorialId).select("id"));

    const delivered = await deliver({ type: "checkout.session.completed", object: paidSession(order) });

    expect(delivered.response.status).toBe(200);
    expect(await getOrder(order.id)).toMatchObject({ status: "paid" });
    expect(await getMemorial(memorialId)).toMatchObject({ tier: "memorial", status: "hidden" });
  });

  it("odbija ispunjenje kad plaćeni iznos ili valuta ne odgovaraju narudžbi", async () => {
    const memorialId = await createMemorial(owner.id);
    const { order } = await placeOrder(owner, [memorialItem(memorialId)]);
    const silenced = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const cheaper = await deliver({
        type: "checkout.session.completed",
        object: paidSession(order, { amount_total: order.total_cents - 1 }),
      });
      const otherCurrency = await deliver({
        type: "checkout.session.completed",
        object: paidSession(order, { currency: "usd" }),
      });
      const otherSession = await deliver({
        type: "checkout.session.completed",
        object: paidSession(order, { id: "cs_test_neka_druga_sesija" }),
      });

      // Ponavljanje ne bi pomoglo, pa Stripe dobiva 200, a razlog ostaje zapisan uz događaj.
      expect([cheaper.response.status, otherCurrency.response.status, otherSession.response.status]).toEqual([
        200, 200, 200,
      ]);
      expect((await storedEvent(cheaper.id))?.error).toMatch(/^amount_mismatch/);
      expect((await storedEvent(otherCurrency.id))?.error).toMatch(/^amount_mismatch/);
      expect((await storedEvent(otherSession.id))?.error).toBe("session_mismatch");
    } finally {
      silenced.mockRestore();
    }
    expect(await getOrder(order.id)).toMatchObject({ status: "pending", paid_at: null });
    expect(await getMemorial(memorialId)).toMatchObject({ tier: "free", status: "draft" });
    expect(await entitlementsOf(order.id)).toHaveLength(0);
    expect(await donationsOf(order.id)).toHaveLength(0);
    expect(revalidateTag).not.toHaveBeenCalled();

    // Ispravan iznos nakon toga i dalje prolazi.
    await pay(order);
    expect(await getOrder(order.id)).toMatchObject({ status: "paid" });
  });

  it("neplaćena sesija čeka potvrdu odgođenog plaćanja", async () => {
    const memorialId = await createMemorial(owner.id);
    const { order } = await placeOrder(owner, [memorialItem(memorialId)]);
    const session = paidSession(order);

    const unpaid = await deliver({
      type: "checkout.session.completed",
      object: { ...session, payment_status: "unpaid" },
    });
    expect(unpaid.response.status).toBe(200);
    expect(await getOrder(order.id)).toMatchObject({ status: "pending" });
    expect(await entitlementsOf(order.id)).toHaveLength(0);

    const succeeded = await deliver({ type: "checkout.session.async_payment_succeeded", object: session });
    expect(succeeded.response.status).toBe(200);
    expect(await getOrder(order.id)).toMatchObject({ status: "paid" });
    expect(await getMemorial(memorialId)).toMatchObject({ tier: "memorial", status: "published" });
  });

  it("istekla sesija zatvara narudžbu koja čeka; nepoznati događaji se samo potvrđuju", async () => {
    const memorialId = await createMemorial(owner.id);
    const { order } = await placeOrder(owner, [memorialItem(memorialId)]);
    const session = paidSession(order, { status: "expired", payment_status: "unpaid" });

    const expired = await deliver({ type: "checkout.session.expired", object: session });
    expect(expired.response.status).toBe(200);
    expect(await getOrder(order.id)).toMatchObject({ status: "expired", paid_at: null });

    const paidOrder = await placeOrder(owner, [memorialItem(memorialId)]);
    await pay(paidOrder.order);
    const late = await deliver({
      type: "checkout.session.expired",
      object: paidSession(paidOrder.order, { status: "expired" }),
    });
    expect(late.response.status).toBe(200);
    expect(await getOrder(paidOrder.order.id)).toMatchObject({ status: "paid" });

    const ignored = await deliver({ type: "customer.created", object: { id: "cus_test", object: "customer" } });
    expect(ignored.response.status).toBe(200);
    expect(await storedEvent(ignored.id)).toBeNull();
  });
});

// ---------------------------------------------------------------------------------------------

describe("webhook: geste, pokloni, kodovi", () => {
  it("posjetitelj bez računa kupuje više gesta; svaka dobiva svoj rok", async () => {
    const memorialId = await createMemorial(stranger.id, { status: "published" });
    const { params, order } = await placeOrder(null, [
      {
        kind: "gesture",
        productKey: "gesture_30d",
        memorialId,
        gestureKind: "svijeca",
        displayName: "  Ana i Marko ",
        message: "Mislimo na vas.",
      },
      { kind: "gesture", productKey: "gesture_7d", memorialId, gestureKind: "cvijet", displayName: "" },
      { kind: "gesture", productKey: "gesture_365d", memorialId, gestureKind: "loptica", displayName: "Susjedi" },
    ]);

    expect(order).toMatchObject({
      user_id: null,
      email: null,
      discount_cents: 0,
      total_cents: prices.gesture_30d + prices.gesture_7d + prices.gesture_365d,
    });
    expect(order.lines.map((line) => [line.kind, line.product_key, line.memorial_id, line.total_cents])).toEqual([
      ["gesture", "gesture_30d", memorialId, prices.gesture_30d],
      ["gesture", "gesture_7d", memorialId, prices.gesture_7d],
      ["gesture", "gesture_365d", memorialId, prices.gesture_365d],
    ]);
    // E-mail prikuplja Stripe, pa se unaprijed ne šalje.
    expect(params.customer_email).toBeUndefined();
    expect(params.line_items?.map((item) => item.price_data?.product_data?.name)).toEqual([
      "Svijeća, 30 dana",
      "Cvijet, 7 dana",
      "Loptica, godinu dana",
    ]);

    await pay(order);

    expect(await getOrder(order.id)).toMatchObject({ status: "paid", email: "kupac-sa-stripea@example.com" });
    const gestures = must(
      await admin
        .from("gestures")
        .select("order_line_id, memorial_id, kind, display_name, message, starts_at, expires_at, status")
        .eq("memorial_id", memorialId),
    );
    const byLine = new Map(gestures.map((gesture) => [gesture.order_line_id, gesture]));
    const expected = [
      { kind: "svijeca", display_name: "Ana i Marko", message: "Mislimo na vas.", days: 30 },
      { kind: "cvijet", display_name: "Netko tko pamti", message: null, days: 7 },
      { kind: "loptica", display_name: "Susjedi", message: null, days: 365 },
    ];
    expect(gestures).toHaveLength(3);
    order.lines.forEach((line, index) => {
      const gesture = byLine.get(line.id);
      expect(gesture).toMatchObject({
        memorial_id: memorialId,
        kind: expected[index].kind,
        display_name: expected[index].display_name,
        message: expected[index].message,
        status: "active",
      });
      const expires = new Date(String(gesture?.expires_at)).getTime();
      expect(Math.abs(expires - (Date.now() + expected[index].days * DAY_MS))).toBeLessThan(2 * 60_000);
    });
    expect(await entitlementsOf(order.id)).toHaveLength(0);
    expect(await donationsOf(order.id)).toHaveLength(0);
    expect(revalidateTag).toHaveBeenCalledWith(`memorial:${memorialId}`, NOW);
  });

  it("gesta ide samo na objavljen memorijal koji javnost može vidjeti", async () => {
    const draft = await createMemorial(stranger.id);
    const hidden = await createMemorial(stranger.id, { status: "hidden" });
    const privateOne = await createMemorial(stranger.id, { status: "published", tier: "memorial", visibility: "private" });
    const unlisted = await createMemorial(stranger.id, { status: "published", tier: "memorial", visibility: "unlisted" });
    const gestureFor = (memorialId: string): CheckoutItem => ({
      kind: "gesture",
      productKey: "gesture_7d",
      memorialId,
      gestureKind: "sapica",
      displayName: "Iva",
    });

    for (const memorialId of [draft, hidden, privateOne, randomUUID()]) {
      expect(await startCheckout(null, [gestureFor(memorialId)])).toMatchObject({ ok: false, error: "not_allowed" });
    }
    expect(sessionCreate).not.toHaveBeenCalled();

    const { order } = await placeOrder(null, [gestureFor(unlisted)]);
    expect(order.lines[0]).toMatchObject({ memorial_id: unlisted, meta: { kind: "sapica", display_name: "Iva" } });
  });

  it("poklon stvara kod i slobodno pravo, a primatelj dobiva e-mail s poveznicom", async () => {
    const future = new Date(Date.now() + 30 * DAY_MS).toISOString();
    const { order } = await placeOrder(owner, [
      {
        kind: "gift",
        productKey: "memorial_portrait",
        recipientEmail: "  Primateljica@Example.com ",
        recipientName: "Maja",
        buyerName: "Teta Ljubica",
        message: "Mislim na tebe i na Bobija.\nJavi se kad budeš mogla.",
      },
      { kind: "gift", productKey: "memorial", recipientEmail: "kasnije@example.com", sendAt: future },
    ]);
    expect(order.lines[0].meta).toEqual({
      recipient_email: "primateljica@example.com",
      recipient_name: "Maja",
      buyer_name: "Teta Ljubica",
      message: "Mislim na tebe i na Bobija.\nJavi se kad budeš mogla.",
    });

    await pay(order);

    const gifts = must(
      await admin
        .from("gifts")
        .select("order_line_id, entitlement_id, code, buyer_name, recipient_name, recipient_email, message, send_at, sent_at, redeemed_by")
        .in(
          "order_line_id",
          order.lines.map((line) => line.id),
        ),
    );
    const now = gifts.find((gift) => gift.order_line_id === order.lines[0].id);
    const later = gifts.find((gift) => gift.order_line_id === order.lines[1].id);
    expect(now).toMatchObject({
      recipient_email: "primateljica@example.com",
      recipient_name: "Maja",
      buyer_name: "Teta Ljubica",
      redeemed_by: null,
    });
    expect(now?.code).toMatch(/^[0-9a-f]{24}$/);
    expect(later?.code).toMatch(/^[0-9a-f]{24}$/);
    expect(later?.code).not.toBe(now?.code);

    const entitlements = await entitlementsOf(order.id);
    expect(entitlements).toHaveLength(2);
    expect(entitlements.find((item) => item.id === now?.entitlement_id)).toMatchObject({
      tier: "portrait",
      status: "available",
      owner_id: null,
      memorial_id: null,
    });
    expect(entitlements.find((item) => item.id === later?.entitlement_id)).toMatchObject({
      tier: "memorial",
      status: "available",
      owner_id: null,
    });
    // Donacija se bilježi i za poklonjene memorijale.
    expect((await donationsOf(order.id)).map((entry) => entry.amount_cents)).toEqual([donationCents, donationCents]);

    // Odmah se šalje samo poklon bez zakazanog datuma; zakazani ostaje neposlan.
    // (Uz to ide i obavijest o plaćenoj narudžbi na adresu servisa i potvrda kupcu.)
    const giftEmails = vi.mocked(sendEmail).mock.calls.filter(([input]) => input.text.includes(checkout.giftEmail.heading));
    expect(giftEmails).toHaveLength(1);
    expect(ownerNotices()).toHaveLength(1);
    const email = giftEmails[0][0];
    expect(email.to).toBe("primateljica@example.com");
    expect(email.subject).toContain("Teta Ljubica");
    for (const body of [email.text, email.html]) {
      expect(body).toContain(`${SITE_URL}/poklon/${now?.code}`);
      expect(body).toContain("Teta Ljubica");
      expect(body).toContain("Mislim na tebe i na Bobija.");
      expect(body).toContain("Memorijal + Portret");
    }
    expect(now?.sent_at).not.toBeNull();
    expect(later?.sent_at).toBeNull();
    expect(new Date(String(later?.send_at)).toISOString()).toBe(future);
  });

  /** Plaćen poklon sa zadanim danom slanja; vraća kako stoji u bazi. */
  async function paidGift(recipientEmail: string, sendAt?: string) {
    const { order } = await placeOrder(owner, [{ kind: "gift", productKey: "memorial", recipientEmail, ...(sendAt ? { sendAt } : {}) }]);
    await pay(order);
    const read = async () =>
      must(await admin.from("gifts").select("id, sent_at").eq("order_line_id", order.lines[0].id).single());
    return { read };
  }
  const giftMailsTo = (address: string) => vi.mocked(sendEmail).mock.calls.filter(([input]) => input.to === address);

  it("zakazani poklon odlazi na odabrani dan u 7:15 po Zagrebu, zimi i ljeti, a ne dan ranije ni kasnije", async () => {
    for (const [label, day, before, morning] of [
      // Obrazac sprema 7:00 UTC odabranog dana, a posao ide u 7:15 po Zagrebu: 6:15 UTC zimi, 5:15 UTC ljeti.
      ["zima", "2031-02-14", "2031-02-13T06:15:00Z", "2031-02-14T06:15:00Z"],
      ["ljeto", "2031-07-14", "2031-07-13T05:15:00Z", "2031-07-14T05:15:00Z"],
    ] as const) {
      const address = `poklon-${label}-${run}@example.com`;
      const gift = await paidGift(address, `${day}T07:00:00+00:00`);
      await sendDueGifts(new Date(before));
      expect(giftMailsTo(address), label).toHaveLength(0);
      await sendDueGifts(new Date(morning));
      expect(giftMailsTo(address), label).toHaveLength(1);
      expect((await gift.read()).sent_at).not.toBeNull();
      // Drugo pokretanje istog dana ne šalje ponovno.
      await sendDueGifts(new Date(morning));
      expect(giftMailsTo(address), label).toHaveLength(1);
    }
  });

  it("poklon čiji e-mail nije otišao ostaje neposlan i zakazani posao ga ponavlja, ali ne zauvijek", async () => {
    const address = `poklon-odbijen-${run}@example.com`;
    const silenced = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.mocked(sendEmail).mockImplementation(async (input) => input.to !== address);
    try {
      // Servis odbije poruku odmah nakon plaćanja.
      const gift = await paidGift(address);
      expect(giftMailsTo(address)).toHaveLength(1);
      expect((await gift.read()).sent_at).toBeNull();

      // Ni zakazani posao ne uspije: poklon se ne smije voditi kao poslan.
      const failed = await sendDueGifts();
      expect(failed.failed).toBeGreaterThanOrEqual(1);
      expect(giftMailsTo(address)).toHaveLength(2);
      expect((await gift.read()).sent_at).toBeNull();

      // Dva tjedna nakon dospijeća se više ne pokušava.
      await sendDueGifts(new Date(Date.now() + 15 * DAY_MS));
      expect(giftMailsTo(address)).toHaveLength(2);

      vi.mocked(sendEmail).mockImplementation(async () => true);
      const retried = await sendDueGifts();
      expect(retried.sent).toBeGreaterThanOrEqual(1);
      expect(giftMailsTo(address)).toHaveLength(3);
      expect((await gift.read()).sent_at).not.toBeNull();
    } finally {
      vi.mocked(sendEmail).mockImplementation(async () => true);
      silenced.mockRestore();
    }
  });

  it("kod za jednu upotrebu ne može se platiti na dva računa ni iskoristiti više puta besplatno", async () => {
    const [first, second] = await Promise.all([createUser("kod-prvi"), createUser("kod-drugi")]);
    const once = await createPromo({ discount_type: "percent", discount_value: 30, max_redemptions: 1 });
    const firstMemorial = await createMemorial(first.id);
    const secondMemorial = await createMemorial(second.id);

    const before = Math.floor(Date.now() / 1000);
    const opened = await placeOrder(first, [memorialItem(firstMemorial)], { promoCode: once.code });
    // Stranica za plaćanje s takvim kodom traje pola sata, da odustajanje ne zadrži kod cijeli dan.
    expect(opened.params.expires_at).toBeGreaterThan(before + 30 * 60);
    expect(opened.params.expires_at).toBeLessThan(before + 35 * 60);
    expect(await startCheckout(second, [memorialItem(secondMemorial)], { promoCode: once.code })).toMatchObject({
      ok: false,
      error: "promo_invalid",
    });

    // Isti kupac koji se vratio i pokušava ponovno nije blokiran; ranija stranica za plaćanje se zatvara.
    const again = await placeOrder(first, [memorialItem(firstMemorial)], { promoCode: once.code });
    expect(sessionExpire).toHaveBeenCalledWith(opened.order.stripe_checkout_session_id);
    expect(await getOrder(opened.order.id)).toMatchObject({ status: "expired" });
    await pay(again.order);
    expect(await redeemedCount(once.id)).toBe(1);

    // Kod od 100 % se ispunjava odmah, pa istodobni zahtjevi ne smiju svi proći.
    const free = await createPromo({ discount_type: "percent", discount_value: 100, max_redemptions: 1 });
    const memorials = await Promise.all(Array.from({ length: 4 }, () => createMemorial(second.id)));
    const results = await Promise.all(memorials.map((id) => startCheckout(second, [memorialItem(id)], { promoCode: free.code })));
    expect(results.filter((result) => result.ok)).toHaveLength(1);
    for (const result of results) {
      if (!result.ok) {
        expect(result.error).toBe("promo_invalid");
      }
    }
    expect(await redeemedCount(free.id)).toBe(1);
    const tiers = must(await admin.from("memorials").select("tier").in("id", memorials));
    expect(tiers.filter((row) => row.tier !== "free")).toHaveLength(1);
  });

  it("kupcu koji već ima plaćen spomen izračun prije plaćanja daje isti iznos kao i naplata, a slabiji kod dobiva objašnjenje", async () => {
    const buyer = await createUser("ponovna");
    await createMemorial(buyer.id, { tier: "memorial" });
    const memorialId = await createMemorial(buyer.id);
    const quoted = await quoteCart({ viewer: buyer, items: [memorialItem(memorialId)] });
    const discount = percentOf(prices.memorial, repeatPct);
    expect(quoted).toMatchObject({ ok: true, quote: { totalCents: prices.memorial - discount, lines: [{ discountReason: "repeat" }] } });
    const { params } = await placeOrder(buyer, [memorialItem(memorialId)]);
    expect(params.line_items?.[0].price_data?.unit_amount).toBe(prices.memorial - discount);

    const weaker = await createPromo({ discount_type: "percent", discount_value: 5 });
    actionViewer.current = buyer;
    try {
      const check = await checkMemorialPromoAction(memorialId, "memorial", weaker.code);
      expect(check).toEqual({ ok: false, error: wizard.review.paid.promoRepeat });
    } finally {
      actionViewer.current = null;
    }
  });

  it("kod za popust povećava broj iskorištenja, a partnerski kod stvara proviziju", async () => {
    const buyer = await createUser("kodovi");
    const promoMemorial = await createMemorial(buyer.id);
    const promo = await createPromo({ discount_type: "percent", discount_value: 15, max_redemptions: 5 });
    const first = await placeOrder(buyer, [memorialItem(promoMemorial)], { promoCode: ` ${promo.code.toLowerCase()} ` });
    const promoDiscount = percentOf(prices.memorial, 15);
    expect(first.order).toMatchObject({
      promo_code_id: promo.id,
      discount_cents: promoDiscount,
      total_cents: prices.memorial - promoDiscount,
    });
    expect(first.order.lines[0]).toMatchObject({ discount_cents: promoDiscount, discount_reason: "promo" });
    expect(first.params.line_items?.[0].price_data?.unit_amount).toBe(prices.memorial - promoDiscount);
    // Kod se troši tek kad je narudžba plaćena.
    expect(await redeemedCount(promo.id)).toBe(0);
    await pay(first.order);
    expect(await redeemedCount(promo.id)).toBe(1);

    const partner = must(
      await admin
        .from("partners")
        .insert({ name: `Testna ambulanta ${run}`, type: "vet", commission_type: "percent", commission_value: 10 })
        .select("id")
        .single(),
    );
    partnerIds.push(partner.id);
    const partnerCode = await createPromo({ discount_type: "fixed", discount_value: 500, partner_id: partner.id });
    const partnerMemorial = await createMemorial(buyer.id);
    // Kupac sada ima plaćeni memorijal, pa je i popust za ponovnu kupnju u igri; fiksni kod
    // mora biti veći da bi pobijedio.
    const repeatDiscount = percentOf(prices.memorial_portrait, repeatPct);
    expect(repeatDiscount).toBeGreaterThan(500);
    const larger = await createPromo({ discount_type: "fixed", discount_value: repeatDiscount + 100, partner_id: partner.id });

    const loses = await placeOrder(buyer, [memorialItem(partnerMemorial, { productKey: "memorial_portrait" })], {
      promoCode: partnerCode.code,
    });
    expect(loses.order.lines[0]).toMatchObject({ discount_cents: repeatDiscount, discount_reason: "repeat" });
    expect(loses.order.promo_code_id).toBeNull();

    const wins = await placeOrder(buyer, [memorialItem(partnerMemorial, { productKey: "memorial_portrait" })], {
      promoCode: larger.code,
    });
    expect(wins.order.lines[0]).toMatchObject({ discount_cents: repeatDiscount + 100, discount_reason: "partner" });
    expect(wins.order.promo_code_id).toBe(larger.id);
    await pay(wins.order);

    const total = prices.memorial_portrait - repeatDiscount - 100;
    const commissions = must(
      await admin
        .from("partner_commissions")
        .select("partner_id, order_id, base_cents, commission_cents, status")
        .eq("partner_id", partner.id),
    );
    expect(commissions).toEqual([
      {
        partner_id: partner.id,
        order_id: wins.order.id,
        base_cents: total,
        commission_cents: Math.round(total * 0.1),
        status: "accrued",
      },
    ]);
    expect(await redeemedCount(larger.id)).toBe(1);
    expect(await redeemedCount(partnerCode.id)).toBe(0);
  });

  it("provjera koda kaže unaprijed da kod daje besplatnu objavu, a objava ne traži plaćanje ni kvačicu", async () => {
    const buyer = await createUser("kodprovjera");
    const memorialId = await createMemorial(buyer.id);
    const full = await createPromo({ discount_type: "percent", discount_value: 100 });
    const half = await createPromo({ discount_type: "percent", discount_value: 50 });
    actionViewer.current = buyer;
    try {
      expect(await checkMemorialPromoAction(memorialId, "memorial", ` ${full.code.toLowerCase()} `)).toEqual({
        ok: true,
        code: full.code,
        subtotalCents: prices.memorial,
        totalCents: 0,
      });
      expect(await checkMemorialPromoAction(memorialId, "memorial", half.code)).toMatchObject({
        ok: true,
        totalCents: prices.memorial - percentOf(prices.memorial, 50),
      });
      expect(await checkMemorialPromoAction(memorialId, "memorial", "NEPOSTOJI-123")).toMatchObject({ ok: false });
      expect(await checkMemorialPromoAction(memorialId, "memorial", "  ")).toMatchObject({ ok: false });
      // Provjera ništa ne stvara.
      expect(await ordersOfUser(buyer.id)).toBe(0);

      // Djelomičan popust i dalje traži suglasnost prije plaćanja.
      const partial = new FormData();
      partial.set("product", "memorial");
      partial.set("promo", half.code);
      expect(await startMemorialCheckoutAction(memorialId, "/x", { error: null }, partial)).toEqual({
        error: expect.any(String),
      });
      expect(await ordersOfUser(buyer.id)).toBe(0);

      // Kod od 100 % objavljuje spomen bez Stripea i bez kvačice.
      const free = new FormData();
      free.set("product", "memorial");
      free.set("promo", full.code);
      await expect(startMemorialCheckoutAction(memorialId, "/x", { error: null }, free)).rejects.toThrow(
        `REDIRECT:${SITE_URL}/naplata/uspjeh?n=`,
      );
      expect(sessionCreate).not.toHaveBeenCalled();
      const { data } = await admin.from("orders").select("id, total_cents, status").eq("user_id", buyer.id);
      for (const row of data ?? []) {
        orderIds.add(row.id);
      }
      expect(data).toEqual([expect.objectContaining({ total_cents: 0, status: "paid" })]);
      expect(await getMemorial(memorialId)).toMatchObject({ tier: "memorial", status: "published" });
    } finally {
      actionViewer.current = null;
    }
  });

  it("narudžba od 0 € preskače Stripe i ispunjava se odmah", async () => {
    const buyer = await createUser("besplatno");
    const memorialId = await createMemorial(buyer.id);
    const full = await createPromo({ discount_type: "percent", discount_value: 100 });

    const result = await startCheckout(buyer, [memorialItem(memorialId)], { promoCode: full.code });

    expect(sessionCreate).not.toHaveBeenCalled();
    expect(result.ok).toBe(true);
    const url = new URL(result.ok ? result.url : "http://x");
    expect(`${url.origin}${url.pathname}`).toBe(`${SITE_URL}/naplata/uspjeh`);
    const orderId = String(url.searchParams.get("n"));
    orderIds.add(orderId);

    const order = await getOrder(orderId);
    expect(order).toMatchObject({
      status: "paid",
      total_cents: 0,
      discount_cents: prices.memorial,
      promo_code_id: full.id,
      stripe_checkout_session_id: null,
      stripe_payment_intent_id: null,
    });
    expect(order.withdrawal_waiver_at).not.toBeNull();
    expect(await getMemorial(memorialId)).toMatchObject({ tier: "memorial", status: "published" });
    expect(await entitlementsOf(orderId)).toEqual([
      expect.objectContaining({ status: "applied", memorial_id: memorialId, owner_id: buyer.id }),
    ]);
    expect(await redeemedCount(full.id)).toBe(1);
    expect(revalidateTag).toHaveBeenCalledWith(`memorial:${memorialId}`, NOW);
    // Ništa nije naplaćeno, pa obavijesti o plaćenoj narudžbi nema.
    expect(ownerNotices()).toHaveLength(0);
  });
});

// ---------------------------------------------------------------------------------------------

describe("privatnost plaćenog spomena", () => {
  /** Spomen s naslovnom fotografijom i dovoljno dugom posvetom: kao javan bi ušao i u sitemap. */
  async function fullMemorial(ownerId: string, overrides: { status?: string } = {}): Promise<string> {
    const id = await createMemorial(ownerId, overrides);
    const photo = must(
      await admin.from("memorial_photos").insert({ memorial_id: id, storage_path: `${id}/test.jpg` }).select("id").single(),
    );
    const { error } = await admin
      .from("memorials")
      .update({ cover_photo_id: photo.id, dedication: "Posveta koja je dovoljno duga da bi javni spomen bio ponuđen tražilicama, pa se razlika vidi samo po vidljivosti." })
      .eq("id", id);
    expect(error).toBeNull();
    return id;
  }

  /** Sva mjesta na kojima se javni spomen pojavljuje bez poveznice vlasnika. */
  async function publicPlaces(id: string) {
    const { slug } = await getMemorial(id);
    const { data: flower } = await admin.from("meadow_flowers").select("status").eq("memorial_id", id).maybeSingle();
    const { data: anonymous } = await createAnonClient().from("memorials").select("id").eq("id", id);
    const image = await ShareImage({ params: Promise.resolve({ slug }) }).catch(() => "rendered" as const);
    return {
      livada: (await listLivada(null, null, 0)).items.some((item) => item.id === id),
      sitemap: (await sitemap()).some((entry) => entry.url.endsWith(`/spomen/${slug}`)),
      publicView: (await getPublicMemorialBySlug(slug)) !== null,
      // Slika za dijeljenje za spomen koji nije javan ne postoji (404).
      shareImage: image === "rendered" || image.status !== 404,
      flower: flower?.status === "visible",
      anonymous: (anonymous ?? []).length > 0,
    };
  }
  const nowhere = { livada: false, sitemap: false, publicView: false, shareImage: false, flower: false, anonymous: false };

  it("obrazac šalje odabranu vidljivost; nepoznata vrijednost postaje javno", async () => {
    const buyer = await createUser("vidljivost-obrazac");
    actionViewer.current = buyer;
    try {
      for (const [sent, stored] of [
        ["private", "private"],
        ["unlisted", "unlisted"],
        ["public", "public"],
        ["svima-osim-susjedu", "public"],
      ] as const) {
        const memorialId = await createMemorial(buyer.id);
        const form = new FormData();
        form.set("product", "memorial");
        form.set("visibility", sent);
        form.set("waiver", "on");
        await expect(
          startMemorialCheckoutAction(memorialId, `/izradi/${memorialId}/pregled`, { error: null }, form),
        ).rejects.toThrow("REDIRECT:https://checkout.stripe.test/");
        const { data } = await admin
          .from("orders")
          .select("id, order_lines(memorial_id, meta)")
          .eq("user_id", buyer.id)
          .order("created_at", { ascending: false })
          .limit(1)
          .single();
        orderIds.add(data!.id);
        expect(data!.order_lines).toEqual([{ memorial_id: memorialId, meta: { publish: true, visibility: stored } }]);
      }
    } finally {
      actionViewer.current = null;
    }
  });

  it("kvačica za podsjetnike uz plaćanje upisuje pristanak tek s plaćenim paketom, a bez nje ništa", async () => {
    const buyer = await createUser("podsjetnici-obrazac");
    actionViewer.current = buyer;
    const prefs = async (memorialId: string) =>
      must(await admin.from("reminder_prefs").select("user_id, birthday, adoption, anniversary").eq("memorial_id", memorialId));
    try {
      for (const checked of [true, false]) {
        const memorialId = await createMemorial(buyer.id);
        const form = new FormData();
        form.set("product", "memorial");
        form.set("visibility", "public");
        form.set("waiver", "on");
        if (checked) {
          form.set("reminders", "on");
        }
        await expect(
          startMemorialCheckoutAction(memorialId, `/izradi/${memorialId}/pregled`, { error: null }, form),
        ).rejects.toThrow("REDIRECT:https://checkout.stripe.test/");
        const { data } = await admin
          .from("orders")
          .select("id")
          .eq("user_id", buyer.id)
          .order("created_at", { ascending: false })
          .limit(1)
          .single();
        orderIds.add(data!.id);
        expect(await prefs(memorialId)).toEqual([]);
        await pay(await getOrder(data!.id));
        expect(await prefs(memorialId)).toEqual(
          checked ? [{ user_id: buyer.id, birthday: true, adoption: true, anniversary: true }] : [],
        );
      }
    } finally {
      actionViewer.current = null;
    }
  });

  it("spomen plaćen i objavljen kao privatan ili „samo s poveznicom” od prve sekunde nije na Livadi, u sitemapu ni u slici za dijeljenje", async () => {
    for (const visibility of ["private", "unlisted"] as const) {
      const memorialId = await fullMemorial(owner.id);
      const { order } = await placeOrder(owner, [memorialItem(memorialId, { publish: true, visibility })]);
      await pay(order);
      expect(await getMemorial(memorialId)).toMatchObject({ tier: "memorial", status: "published", visibility });
      expect(await publicPlaces(memorialId)).toEqual(nowhere);
    }
    // Isti spomen plaćen kao javan je na svim tim mjestima, pa gornja provjera nije prazna.
    const publicId = await fullMemorial(owner.id);
    const { order } = await placeOrder(owner, [memorialItem(publicId, { publish: true, visibility: "public" })]);
    await pay(order);
    expect(await publicPlaces(publicId)).toMatchObject({ livada: true, sitemap: true, publicView: true, flower: true, anonymous: true });
  });

  it("„samo s poveznicom” nakon plaćanja otvara jedino ispravan ključ", async () => {
    const memorialId = await fullMemorial(owner.id);
    const { order } = await placeOrder(owner, [memorialItem(memorialId, { publish: true, visibility: "unlisted" })]);
    await pay(order);
    const { data } = await admin.from("memorials").select("share_key").eq("id", memorialId).single();
    const read = (shareKey?: string) => createAnonClient(shareKey ? { shareKey } : undefined).from("memorials").select("id").eq("id", memorialId);
    expect((await read()).data).toEqual([]);
    expect((await read("0".repeat(32))).data).toEqual([]);
    expect((await read(data!.share_key)).data).toEqual([{ id: memorialId }]);
  });

  it("dodavanje Memorijala već objavljenom javnom spomenu uz izbor „privatno” skida ga s javnih mjesta", async () => {
    const memorialId = await fullMemorial(owner.id, { status: "published" });
    expect(await publicPlaces(memorialId)).toMatchObject({ livada: true, sitemap: true, publicView: true, flower: true, anonymous: true });
    const before = await getMemorial(memorialId);

    const { order } = await placeOrder(owner, [memorialItem(memorialId, { publish: true, visibility: "private" })]);
    await pay(order);

    const after = await getMemorial(memorialId);
    expect(after).toMatchObject({ tier: "memorial", status: "published", visibility: "private" });
    // Adresa objavljenog spomena se ne mijenja.
    expect(after.slug).toBe(before.slug);
    expect(await publicPlaces(memorialId)).toEqual(nowhere);
    expect(revalidateTag).toHaveBeenCalledWith(`memorial:${memorialId}`, NOW);
    expect(revalidateTag).toHaveBeenCalledWith("livada", NOW);
    expect(revalidateTag).toHaveBeenCalledWith("sitemap", NOW);
    // Popis cvjetova Velike livade i stranica traga imaju vlastitu oznaku; bez nje bi cvijet s
    // imenom i adresom spomena ostao u predmemoriji i nakon što je spomen postao privatan.
    expect(revalidateTag).toHaveBeenCalledWith("livada-tragovi", NOW);
  });
});

describe("webhook: povrat novca", () => {
  it("charge.refunded opoziva pravo, vraća memorijal u nacrt i stornira donaciju", async () => {
    const buyer = await createUser("povrat");
    const memorialId = await createMemorial(buyer.id);
    const target = await createMemorial(stranger.id, { status: "published" });
    const { order } = await placeOrder(buyer, [
      memorialItem(memorialId, { productKey: "memorial_portrait", visibility: "private" }),
      { kind: "gesture", productKey: "gesture_7d", memorialId: target, gestureKind: "poslastica", displayName: "Povrat" },
    ]);
    const { paymentIntent } = await pay(order);
    expect(await getMemorial(memorialId)).toMatchObject({ tier: "portrait", status: "published", visibility: "private" });
    vi.mocked(revalidateTag).mockClear();

    const charge = { id: "ch_test_povrat", object: "charge", payment_intent: paymentIntent, metadata: {} };

    // Djelomičan povrat ništa ne opoziva.
    const partial = await deliver({
      type: "charge.refunded",
      object: { ...charge, refunded: false, amount: order.total_cents, amount_refunded: 100 },
    });
    expect(partial.response.status).toBe(200);
    expect(await getOrder(order.id)).toMatchObject({ status: "paid", refunded_at: null });
    expect(await getMemorial(memorialId)).toMatchObject({ tier: "portrait", status: "published" });

    const full = { ...charge, refunded: true, amount: order.total_cents, amount_refunded: order.total_cents };
    const refunded = await deliver({ type: "charge.refunded", object: full });
    const again = await deliver({ type: "charge.refunded", object: full });
    expect([refunded.response.status, again.response.status]).toEqual([200, 200]);

    const after = await getOrder(order.id);
    expect(after.status).toBe("refunded");
    expect(after.refunded_at).not.toBeNull();
    expect(await entitlementsOf(order.id)).toEqual([
      expect.objectContaining({ status: "revoked", memorial_id: memorialId }),
    ]);
    // Privatan sadržaj ne smije povratom postati javan: memorijal se vraća u nacrt.
    expect(await getMemorial(memorialId)).toMatchObject({ tier: "free", status: "draft", visibility: "public" });
    expect(await donationsOf(order.id)).toEqual([
      expect.objectContaining({ amount_cents: donationCents, status: "reversed" }),
    ]);
    const gesture = must(
      await admin.from("gestures").select("status").eq("order_line_id", after.lines[1].id).single(),
    );
    expect(gesture.status).toBe("refunded");
    expect(revalidateTag).toHaveBeenCalledWith(`memorial:${memorialId}`, NOW);
    // I memorijal na kojem je bila vraćena gesta mora dobiti svjež prikaz.
    expect(revalidateTag).toHaveBeenCalledWith(`memorial:${target}`, NOW);
    expect(revalidateTag).toHaveBeenCalledWith("donations", "max");
    expect((await storedEvent(refunded.id))?.processed_at).not.toBeNull();
  });

  it("povrat za nepoznato plaćanje se potvrđuje, a povrat prije ispunjenja traži ponovni pokušaj", async () => {
    const memorialId = await createMemorial(owner.id);
    const { order } = await placeOrder(owner, [memorialItem(memorialId)]);
    const silenced = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const unknown = await deliver({
        type: "charge.refunded",
        object: { id: "ch_test_tudje", object: "charge", refunded: true, payment_intent: paymentIntentId(), metadata: {} },
      });
      expect(unknown.response.status).toBe(200);
      expect((await storedEvent(unknown.id))?.error).toBe("order_not_found");

      // Stripe je povrat isporučio prije potvrde plaćanja: mora ga ponoviti kasnije.
      const session = paidSession(order);
      const early = {
        id: "ch_test_rano",
        object: "charge",
        refunded: true,
        payment_intent: session.payment_intent,
        metadata: { order_id: order.id },
      };
      const tooEarly = await deliver({ type: "charge.refunded", object: early });
      expect(tooEarly.response.status).toBe(500);
      const stored = await storedEvent(tooEarly.id);
      expect(stored?.processed_at).toBeNull();
      expect(stored?.error).toBe("refund_before_fulfilment");
      expect(await getOrder(order.id)).toMatchObject({ status: "pending" });

      await deliver({ type: "checkout.session.completed", object: session });
      const retried = await deliver({ id: tooEarly.id, type: "charge.refunded", object: early });
      expect(retried.response.status).toBe(200);
    } finally {
      silenced.mockRestore();
    }
    expect(await getOrder(order.id)).toMatchObject({ status: "refunded" });
    expect(await getMemorial(memorialId)).toMatchObject({ tier: "free", status: "draft" });
  });

  it("povrat dvostruko plaćene nadogradnje ne skida nadogradnju koja je ispravno plaćena", async () => {
    const buyer = await createUser("dvije-nadogradnje");
    const memorialId = await createMemorial(buyer.id, { tier: "memorial" });
    const first = await placeOrder(buyer, [{ kind: "upgrade", memorialId }]);
    const second = await placeOrder(buyer, [{ kind: "upgrade", memorialId }]);
    await pay(first.order);
    const silenced = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      await pay(second.order);
    } finally {
      silenced.mockRestore();
    }
    expect((await admin.rpc("refund_order", { p_order_id: second.order.id })).error).toBeNull();
    expect((await getMemorial(memorialId)).tier).toBe("portrait");
    // Tek povrat jedine preostale plaćene nadogradnje vraća spomen na Memorijal.
    expect((await admin.rpc("refund_order", { p_order_id: first.order.id })).error).toBeNull();
    expect((await getMemorial(memorialId)).tier).toBe("memorial");
  });

  it("skriveni privatni spomen kojem je vraćen novac admin vraća u nacrt, a ne u javnost", async () => {
    const buyer = await createUser("skriven-povrat");
    const memorialId = await createMemorial(buyer.id);
    const { order } = await placeOrder(buyer, [memorialItem(memorialId, { visibility: "private" })]);
    await pay(order);

    const email = `placanje-admin-${run}@example.com`;
    const password = randomUUID();
    const created = await admin.auth.admin.createUser({ email, password, email_confirm: true });
    userIds.push(created.data.user!.id);
    expect((await admin.from("profiles").update({ role: "admin" }).eq("id", created.data.user!.id)).error).toBeNull();
    const adminClient = createAnonClient();
    expect((await adminClient.auth.signInWithPassword({ email, password })).error).toBeNull();
    const setHidden = async (hidden: boolean) =>
      expect((await adminClient.rpc("admin_set_memorial_hidden", { p_id: memorialId, p_hidden: hidden })).error).toBeNull();

    // Bez povrata se vraća onamo gdje je bio.
    await setHidden(true);
    await setHidden(false);
    expect(await getMemorial(memorialId)).toMatchObject({ status: "published", visibility: "private" });

    await setHidden(true);
    expect((await admin.rpc("refund_order", { p_order_id: order.id })).error).toBeNull();
    // Dok je skriven, ostaje skriven: vlasnik ga ne može sam objaviti.
    expect(await getMemorial(memorialId)).toMatchObject({ tier: "free", status: "hidden" });
    await setHidden(false);
    expect(await getMemorial(memorialId)).toMatchObject({ tier: "free", status: "draft" });
    const { data: anonymous } = await createAnonClient().from("memorials").select("id").eq("id", memorialId);
    expect(anonymous).toEqual([]);
    const { data: flower } = await admin.from("meadow_flowers").select("status").eq("memorial_id", memorialId).maybeSingle();
    expect(flower?.status ?? "hidden").toBe("hidden");
  });
});

// ---------------------------------------------------------------------------------------------

describe("potvrda kupcu", () => {
  const notice = async (key: string) =>
    (await admin.from("service_notices").select("attempts, sent_at, failed_at").eq("key", key).maybeSingle()).data;

  it("nakon plaćanja stiže jednom: što je kupljeno, iznos, datum, oznaka, pristanak i kontakt, bez ponude i bez tvrdnje o računu", async () => {
    const buyer = await createUser("potvrda");
    const memorialId = await createMemorial(buyer.id, { name: "Nicky" });
    const code = await createPromo({ discount_type: "percent", discount_value: 10 });
    const { order } = await placeOrder(buyer, [memorialItem(memorialId)], { promoCode: code.code });
    const session = paidSession(order, { customer_details: { email: buyer.email } });
    await deliver({ type: "checkout.session.completed", object: session });
    // Drugi događaj za istu sesiju i dnevni posao ne šalju drugu potvrdu.
    await deliver({ type: "checkout.session.async_payment_succeeded", object: session });
    await sendDueReceipts();

    const mails = receipts().filter((mail) => mail.text.includes(order.id));
    expect(mails).toHaveLength(1);
    const { slug } = await getMemorial(memorialId);
    expect(mails[0].to).toBe(buyer.email);
    for (const part of [
      "Kupljeno: Memorijal (spomen „Nicky”)",
      `Plaćeno: ${formatEuro(order.total_cents)} (kod ${code.code}, popust ${formatEuro(order.discount_cents)})`,
      `Oznaka narudžbe: ${order.id}`,
      "Datum: ",
      "Pristanak na početak isporuke zabilježen je",
      "Ovo je potvrda kupnje, a ne račun.",
      "info@tragsape.com",
      `${SITE_URL}/spomen/${slug}`,
    ]) {
      expect(mails[0].text).toContain(part);
    }
    expect(await notice(`potvrda:${order.id}`)).toMatchObject({ attempts: 1, failed_at: null, sent_at: expect.any(String) });
  });

  it("nejavni spomen: poveznica vodi u račun, ne na adresu ni ključ spomena", async () => {
    const buyer = await createUser("potvrda-nejavni");
    for (const visibility of ["unlisted", "private"] as const) {
      const memorialId = await createMemorial(buyer.id);
      const { order } = await placeOrder(buyer, [memorialItem(memorialId, { visibility })]);
      await pay(order);
      const [mail] = receipts().filter((item) => item.text.includes(order.id));
      const { data } = await admin.from("memorials").select("slug, share_key, status").eq("id", memorialId).single();
      expect(data!.status).toBe("published");
      expect(mail.html).toContain(`href="${SITE_URL}/moji-ljubimci"`);
      expect(mail.html).not.toContain(data!.slug);
      expect(mail.html).not.toContain(data!.share_key);
    }
  });

  it("poklon: kod, poveznica i kad se šalje; gesta na tuđem spomenu nema poveznicu na račun", async () => {
    const { order } = await placeOrder(owner, [
      { kind: "gift", productKey: "memorial", recipientEmail: "odmah@example.com" },
      { kind: "gift", productKey: "memorial", recipientEmail: "poslije@example.com", sendAt: "2031-02-14T07:00:00+00:00" },
    ]);
    await pay(order);
    const [mail] = receipts();
    const { data: gifts } = await admin.from("gifts").select("code, recipient_email").in("order_line_id", order.lines.map((line) => line.id));
    for (const gift of gifts!) {
      expect(mail.text).toContain(`Kod poklona: ${gift.code}`);
      expect(mail.text).toContain(`${SITE_URL}/poklon/${gift.code}`);
    }
    expect(mail.text).toContain("Poklon za odmah@example.com: e-mail s poveznicom šalje se odmah nakon kupnje.");
    expect(mail.text).toContain("Poklon za poslije@example.com: e-mail s poveznicom šalje se 14. veljače 2031.");

    vi.mocked(sendEmail).mockClear();
    const memorialId = await createMemorial(stranger.id, { status: "published" });
    const gesture = await placeOrder(null, [
      { kind: "gesture", productKey: "gesture_30d", memorialId, gestureKind: "svijeca", displayName: "Ana" },
    ]);
    await pay(gesture.order);
    expect(receipts()[0].text).toContain("Kupljeno: Svijeća, 30 dana");
    expect(receipts()[0].text).not.toContain("/moji-ljubimci");
  });

  it("narudžba od 0 € dobiva istu potvrdu, ali bez pristanka koji obrazac tada ne traži", async () => {
    const buyer = await createUser("potvrda-nula");
    const memorialId = await createMemorial(buyer.id);
    const full = await createPromo({ discount_type: "percent", discount_value: 100 });
    const result = await startCheckout(buyer, [memorialItem(memorialId)], { promoCode: full.code });
    orderIds.add(String(new URL(result.ok ? result.url : "http://x").searchParams.get("n")));
    expect(receipts()).toHaveLength(1);
    expect(receipts()[0].to).toBe(buyer.email);
    expect(receipts()[0].text).toContain(`Kod ${full.code} pokrio je cijeli iznos, pa ništa nije naplaćeno.`);
    expect(receipts()[0].text).not.toContain("Pristanak");
  });

  it("neuspjelo slanje ne ruši webhook; dnevni posao ga ponavlja s razmakom i ograničen broj puta", async () => {
    const buyer = await createUser("potvrda-odbijena");
    const memorialId = await createMemorial(buyer.id);
    const { order } = await placeOrder(buyer, [memorialItem(memorialId)]);
    const key = `potvrda:${order.id}`;
    const own = () => receipts().filter((mail) => mail.text.includes(order.id));
    /** Kao da je od zadnjeg neuspjeha prošao dan. */
    const nextDay = () => admin.from("service_notices").update({ failed_at: new Date(Date.now() - DAY_MS).toISOString() }).eq("key", key);
    const silenced = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.mocked(sendEmail).mockImplementation(async (input) => input.subject !== checkout.receipt.subject);
    try {
      await pay(order);
      expect(await getOrder(order.id)).toMatchObject({ status: "paid" });
      expect(own()).toHaveLength(1);
      expect(await notice(key)).toMatchObject({ attempts: 1, sent_at: null, failed_at: expect.any(String) });

      // Posao koji se ponavlja svakih pola minute ne troši odmah sve pokušaje.
      await sendDueReceipts();
      expect(own()).toHaveLength(1);
      // Ali ni ne tvrdi da je sve prošlo: potvrda koja čeka svoj razmak i dalje je neposlana.
      expect((await sendDueReceipts()).failed).toBeGreaterThan(0);

      for (let day = 2; day <= 7; day += 1) {
        await nextDay();
        await sendDueReceipts();
      }
      expect(own()).toHaveLength(5);
      expect(await notice(key)).toMatchObject({ attempts: 5, sent_at: null });
    } finally {
      vi.mocked(sendEmail).mockImplementation(async () => true);
      silenced.mockRestore();
    }
  });

  it("prekid odmah nakon ispunjenja: dnevni posao šalje potvrdu koja nije ni pokušana; vraćen novac i neplaćeno ne dobivaju ništa", async () => {
    const buyer = await createUser("potvrda-prekid");
    const create = async () => (await placeOrder(buyer, [memorialItem(await createMemorial(buyer.id))])).order;
    const [interrupted, refunded, pending] = [await create(), await create(), await create()];
    for (const order of [interrupted, refunded]) {
      must(await admin.rpc("fulfill_order", { p_order_id: order.id, p_payment_intent: paymentIntentId(), p_email: "" }));
    }
    must(await admin.rpc("refund_order", { p_order_id: refunded.id }));
    vi.mocked(sendEmail).mockClear();

    // I dva istodobna pokretanja šalju samo jednu.
    await Promise.all([sendDueReceipts(), sendDueReceipts()]);
    expect(receipts().filter((mail) => mail.text.includes(interrupted.id))).toHaveLength(1);
    for (const order of [refunded, pending]) {
      expect(await sendOrderReceipt(order.id)).toBe("skipped");
      expect(receipts().filter((mail) => mail.text.includes(order.id))).toHaveLength(0);
    }
  });
});

// ---------------------------------------------------------------------------------------------

describe("dojave o plaćanjima koja nisu primijenjena", () => {
  const issues = () => mailsWithSubject(checkout.issueNotice.subject);

  it("plaćeno za spomen koji već ima paket i pogrešan iznos javljaju se jednom, s razlogom i narudžbom", async () => {
    const buyer = await createUser("dojava");
    const memorialId = await createMemorial(buyer.id);
    const first = await placeOrder(buyer, [memorialItem(memorialId, { publish: false })]);
    const second = await placeOrder(buyer, [memorialItem(memorialId, { publish: false })]);
    await pay(first.order);
    expect(issues()).toHaveLength(0);

    const silenced = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const { eventId } = await pay(second.order);
      expect(issues()).toHaveLength(1);
      expect(issues()[0].to).toBe("info@tragsape.com");
      expect(issues()[0].text).toContain(checkout.issueNotice.reasons.memorial_not_free);
      expect(issues()[0].text).toContain(second.order.id);
      expect((await admin.from("stripe_events").select("order_id").eq("event_id", eventId).single()).data).toEqual({
        order_id: second.order.id,
      });

      vi.mocked(sendEmail).mockClear();
      const third = await placeOrder(owner, [memorialItem(await createMemorial(owner.id))]);
      const wrong = await deliver({
        type: "checkout.session.completed",
        object: paidSession(third.order, { amount_total: third.order.total_cents - 1 }),
      });
      expect(wrong.response.status).toBe(200);
      expect(issues().map((mail) => mail.text)).toEqual([expect.stringContaining(checkout.issueNotice.reasons.amount_mismatch)]);
      // Narudžba nije ispunjena, pa ni potvrde kupcu nema.
      expect(receipts()).toHaveLength(0);
      await sendDueOrderIssues();
      // U bazi mogu biti i tuđi neriješeni događaji; o ovoj narudžbi ne ide druga dojava.
      expect(issues().filter((mail) => mail.text.includes(third.order.id))).toHaveLength(1);

      // Istu narudžbu dnevna usporedba ne prijavljuje još jednom: webhook je stigao i razlog je poznat.
      await admin.from("orders").update({ created_at: new Date(Date.now() - 2 * 3600_000).toISOString() }).eq("id", third.order.id);
      sessionRetrieve.mockResolvedValue(paidSession(third.order) as never);
      await checkPendingOrders();
      expect(mailsWithSubject("Plaćeno u Stripeu").filter((mail) => mail.text.includes(third.order.id))).toHaveLength(0);
    } finally {
      silenced.mockRestore();
    }
  });

  it("prekid usred slanja e-mailova ne gubi razlog: zapisan je prije slanja i preživi ponovljenu isporuku", async () => {
    const buyer = await createUser("dojava-prekid");
    const memorialId = await createMemorial(buyer.id);
    const first = await placeOrder(buyer, [memorialItem(memorialId, { publish: false })]);
    const second = await placeOrder(buyer, [memorialItem(memorialId, { publish: false })]);
    await pay(first.order);
    const event = {
      id: `evt_test_${randomUUID().replaceAll("-", "")}`,
      type: "checkout.session.completed",
      object: paidSession(second.order),
    };
    const silenced = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      let whileSending: string | null | undefined;
      vi.mocked(sendEmail).mockImplementationOnce(async () => {
        whileSending = (await storedEvent(event.id))?.error;
        return true;
      });
      await deliver(event);
      expect(whileSending).toContain("memorial_not_free");

      // Kao da je obrada stala prije kraja: događaj nije označen obrađenim, a dojava nije ni krenula.
      await admin.from("stripe_events").update({ processed_at: null }).eq("event_id", event.id);
      await admin.from("service_notices").delete().eq("key", `stripe-dogadaj:${event.id}`);
      vi.mocked(sendEmail).mockClear();
      expect((await deliver(event)).response.status).toBe(200);
      expect((await storedEvent(event.id))?.error).toContain("memorial_not_free");
      expect(issues()).toHaveLength(1);
      expect(receipts()).toHaveLength(0);
    } finally {
      silenced.mockRestore();
    }
  });

  it("dojava koja nije otišla ponavlja se u dnevnom poslu, osim ako je slučaj već riješen", async () => {
    const silenced = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.mocked(sendEmail).mockImplementation(async (input) => input.to !== "info@tragsape.com");
    try {
      const wrong = async () => {
        const { order } = await placeOrder(owner, [memorialItem(await createMemorial(owner.id))]);
        const { id, response } = await deliver({ type: "checkout.session.completed", object: paidSession(order, { currency: "usd" }) });
        expect(response.status).toBe(200);
        return id;
      };
      const [open, resolved] = [await wrong(), await wrong()];
      await admin.from("stripe_events").update({ resolved_at: new Date().toISOString() }).eq("event_id", resolved);
      await admin
        .from("service_notices")
        .update({ failed_at: new Date(Date.now() - DAY_MS).toISOString() })
        .in("key", [`stripe-dogadaj:${open}`, `stripe-dogadaj:${resolved}`]);
      vi.mocked(sendEmail).mockReset();
      vi.mocked(sendEmail).mockImplementation(async () => true);
      await sendDueOrderIssues();
      expect(issues().filter((mail) => mail.text.includes(open))).toHaveLength(1);
      expect(issues().filter((mail) => mail.text.includes(resolved))).toHaveLength(0);
    } finally {
      vi.mocked(sendEmail).mockImplementation(async () => true);
      silenced.mockRestore();
    }
  });
});

// ---------------------------------------------------------------------------------------------

describe("dnevna usporedba sa Stripeom", () => {
  const alerts = (orderId: string) => mailsWithSubject("Plaćeno u Stripeu").filter((mail) => mail.text.includes(orderId));
  /** Narudžba na čekanju stvorena prije zadanog broja sati. */
  async function pendingOrder(ageHours: number) {
    const { order } = await placeOrder(owner, [memorialItem(await createMemorial(owner.id))]);
    must(
      await admin
        .from("orders")
        .update({ created_at: new Date(Date.now() - ageHours * 3600_000).toISOString() })
        .eq("id", order.id)
        .select("id"),
    );
    return order;
  }
  /** Stripe koji za svaku sesiju vraća zadano; sve ostale (iz drugih testova) su neplaćene. */
  function stripeKnows(answers: Record<string, () => unknown>) {
    sessionRetrieve.mockImplementation((async (id: string) =>
      answers[id]?.() ?? { id, payment_status: "unpaid", amount_total: 0 }) as never);
  }

  it("plaćena sesija uz narudžbu na čekanju: dojava jednom, a narudžbu ispunjava samo webhook", async () => {
    const [paid, unpaid, fresh, ancient] = [await pendingOrder(3), await pendingOrder(3), await pendingOrder(0.5), await pendingOrder(15 * 24)];
    stripeKnows(
      Object.fromEntries([paid, fresh, ancient].map((order) => [order.stripe_checkout_session_id!, () => paidSession(order)])),
    );
    const silenced = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      expect(await checkPendingOrders()).toMatchObject({ paid: 1, failed: 0 });
      expect(await checkPendingOrders()).toMatchObject({ paid: 1, failed: 0 });
    } finally {
      silenced.mockRestore();
    }
    expect(alerts(paid.id)).toHaveLength(1);
    expect(alerts(paid.id)[0]).toMatchObject({ to: "info@tragsape.com" });
    expect(alerts(paid.id)[0].html).toContain(`${SITE_URL}/admin/narudzbe/${paid.id}`);
    const asked = sessionRetrieve.mock.calls.map(([id]) => id);
    expect(asked).toContain(unpaid.stripe_checkout_session_id);
    for (const order of [unpaid, fresh, ancient]) {
      expect(alerts(order.id)).toHaveLength(0);
    }
    expect(asked).not.toContain(fresh.stripe_checkout_session_id);
    expect(asked).not.toContain(ancient.stripe_checkout_session_id);
    // Ništa se ne ispunjava.
    expect(await getOrder(paid.id)).toMatchObject({ status: "pending", paid_at: null });
    expect(await entitlementsOf(paid.id)).toHaveLength(0);
  });

  it("kupac koji plati dok provjera traje i slučaj koji je admin riješio ne javljaju se kao neispunjeni", async () => {
    const [meanwhile, handled] = [await pendingOrder(3), await pendingOrder(3)];
    const silenced = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      stripeKnows({
        // Webhook ispuni narudžbu između čitanja popisa i Stripeova odgovora.
        [meanwhile.stripe_checkout_session_id!]: async () => {
          must(await admin.rpc("fulfill_order", { p_order_id: meanwhile.id, p_payment_intent: paymentIntentId(), p_email: "" }));
          return paidSession(meanwhile);
        },
        [handled.stripe_checkout_session_id!]: () => paidSession(handled),
      });
      const { id } = await deliver({ type: "checkout.session.completed", object: paidSession(handled, { currency: "usd" }) });
      const before = (await checkPendingOrders())!.paid;
      expect(alerts(meanwhile.id)).toHaveLength(0);
      expect(alerts(handled.id)).toHaveLength(0);
      await admin.from("stripe_events").update({ resolved_at: new Date().toISOString() }).eq("event_id", id);
      expect((await checkPendingOrders())!.paid).toBe(before - 1);
    } finally {
      silenced.mockRestore();
    }
  });

  it("greška na jednoj sesiji ne zaustavlja ostale, a sesija koje pod ključem nema nije kvar", async () => {
    // Najnovije se pitaju prve, pa plaćena dolazi na red nakon greške.
    const [broken, missing, paid] = [await pendingOrder(1.1), await pendingOrder(1.2), await pendingOrder(1.3)];
    stripeKnows({
      [broken.stripe_checkout_session_id!]: () => {
        throw new Error("Stripe ne odgovara");
      },
      [missing.stripe_checkout_session_id!]: () => {
        throw Object.assign(new Error("No such checkout.session"), { code: "resource_missing" });
      },
      [paid.stripe_checkout_session_id!]: () => paidSession(paid),
    });
    const silenced = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      expect(await checkPendingOrders()).toMatchObject({ paid: 1, failed: 1 });
    } finally {
      silenced.mockRestore();
    }
    expect(alerts(paid.id)).toHaveLength(1);
  });

  it("kad Stripe uopće ne odgovara, ne pita se za svaku narudžbu", async () => {
    for (let index = 0; index < 4; index += 1) {
      await pendingOrder(2);
    }
    sessionRetrieve.mockImplementation((async () => {
      throw new Error("Stripe ne odgovara");
    }) as never);
    const silenced = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      expect(await checkPendingOrders()).toEqual({ checked: 0, paid: 0, failed: 3 });
    } finally {
      silenced.mockRestore();
    }
    expect(sessionRetrieve).toHaveBeenCalledTimes(3);
  });
});

// ---------------------------------------------------------------------------------------------

describe("ograničenje učestalosti po posjetitelju", () => {
  const ipKey = (headers: Record<string, string>) => dailyIpHash(new Request("https://x.local/", { headers }));

  it("kodovi se ne mogu pogađati: ni provjerom ni plaćanjem, a potrošene provjere ne blokiraju plaćanje", async () => {
    const buyer = await createUser("pogadanje");
    const memorialId = await createMemorial(buyer.id);
    const half = await createPromo({ discount_type: "percent", discount_value: 50 });
    const form = new FormData();
    form.set("product", "memorial");
    form.set("promo", half.code);
    form.set("waiver", "on");
    const start = () => startMemorialCheckoutAction(memorialId, "/x", { error: null }, form);
    actionViewer.current = buyer;
    try {
      expect(await checkMemorialPromoAction(memorialId, "memorial", half.code)).toMatchObject({ ok: true });
      const key = `kod:${ipKey(actionHeaders.current)}`;
      await spendRateLimit(key, 30);
      expect(await checkMemorialPromoAction(memorialId, "memorial", half.code)).toEqual({ ok: false, error: checkout.errors.tooManyCodes });
      await expect(start()).rejects.toThrow("REDIRECT:https://checkout.stripe.test/");
      const giftForm = new FormData();
      giftForm.set("recipient_email", `poklon-${randomUUID()}@primjer.hr`);
      giftForm.set("promo", half.code);
      giftForm.set("waiver", "on");
      const startGift = () => startGiftCheckoutAction({ error: null }, giftForm);
      await expect(startGift()).rejects.toThrow("REDIRECT:https://checkout.stripe.test/");
      await spendRateLimit(key, 30);
      expect(await start()).toEqual({ error: checkout.errors.tooManyCodes });
      expect(await startGift()).toEqual({ error: checkout.errors.tooManyCodes });
      // Bez koda ograničenje ne vrijedi.
      form.delete("promo");
      await expect(start()).rejects.toThrow("REDIRECT:https://checkout.stripe.test/");
      // Drugi posjetitelj ima svoj brojač.
      actionHeaders.current = { "x-forwarded-for": randomIp() };
      expect(await checkMemorialPromoAction(memorialId, "memorial", half.code)).toMatchObject({ ok: true });
    } finally {
      actionViewer.current = null;
    }
  });

  it("geste: podmetnut x-forwarded-for ne zaobilazi ograničenje kad je zadano pouzdano zaglavlje", async () => {
    process.env.CLIENT_IP_HEADER = "x-real-ip";
    try {
      const ip = randomIp();
      await spendRateLimit(`geste:${ipKey({ "x-real-ip": ip })}`, 12);
      const form = new FormData();
      form.set("waiver", "on");
      for (let attempt = 0; attempt < 2; attempt += 1) {
        actionHeaders.current = { "x-real-ip": ip, "x-forwarded-for": randomIp() };
        expect(await startGestureCheckoutAction(randomUUID(), "/x", { error: null }, form)).toEqual({ error: gestureMessages.tooMany });
      }
    } finally {
      delete process.env.CLIENT_IP_HEADER;
    }
  });
});
