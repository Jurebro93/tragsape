import "server-only";
import type Stripe from "stripe";
import { formatMoment, issueReasons } from "@/lib/order-notice";
import { formatEuro } from "@/lib/format";
import { fill } from "@/lib/text";
import { checkout } from "@/messages/hr/checkout";
import { alertOwner, type NoticeOutcome } from "@/server/email/service-notice";
import { getStripe } from "@/server/stripe/client";
import { createAdminClient } from "@/server/supabase/admin";
import { isCheckoutConfigured } from "./create";

/**
 * Dojave vlasniku servisa o novcu koji je stigao, a narudžba nije primijenjena kako je naručena. Ovdje se
 * ništa ne ispunjava: narudžbu ispunjava isključivo Stripe webhook.
 */

type Admin = ReturnType<typeof createAdminClient>;

const LIMITS = { maxAttempts: 5, retryMinutes: 60 };
const HOUR_MS = 60 * 60 * 1000;
const RETRY_DAYS = 14;

// ---------------------------------------------------------------------------------------------
// Plaćeno, a nije primijenjeno kako je naručeno (razlog u `stripe_events.error`)
// ---------------------------------------------------------------------------------------------

const PAID_EVENT_TYPES = ["checkout.session.completed", "checkout.session.async_payment_succeeded"];

type IssueEvent = { event_id: string; type: string; order_id: string | null; error: string | null };

/** Dojava o jednom Stripe događaju. Nikad ne baca grešku. */
export async function alertOrderIssue(event: IssueEvent): Promise<NoticeOutcome> {
  if (!event.error || !PAID_EVENT_TYPES.includes(event.type)) {
    return "skipped";
  }
  try {
    const { data: order } = event.order_id
      ? await createAdminClient().from("orders").select("id, email, total_cents").eq("id", event.order_id).maybeSingle()
      : { data: null };
    const t = checkout.issueNotice;
    const reasons = issueReasons(event.error);
    const paragraphs: string[] = reasons.length > 0 ? reasons : [t.other];
    if (order) {
      paragraphs.push(
        fill(checkout.unfulfilledNotice.order, { id: order.id }),
        fill(checkout.ownerNotice.amount, { amount: formatEuro(order.total_cents) }),
        order.email ? fill(checkout.ownerNotice.buyer, { email: order.email }) : checkout.ownerNotice.noBuyer,
      );
    }
    paragraphs.push(fill(t.record, { error: event.error }), fill(t.event, { id: event.event_id }));
    return await alertOwner(
      `stripe-dogadaj:${event.event_id}`,
      {
        subject: t.subject,
        heading: t.heading,
        paragraphs,
        button: { label: t.cta, path: "/admin/sustav#stripe" },
        footnote: t.footnote,
      },
      LIMITS,
    );
  } catch (error) {
    console.error(`[checkout] dojava o plaćanju nije poslana (događaj ${event.event_id})`, error);
    return "failed";
  }
}

/** Dnevni posao: dojave koje uz događaj nisu otišle, za slučajeve koji još nisu riješeni. */
export async function sendDueOrderIssues(now: Date = new Date()): Promise<{ sent: number; failed: number }> {
  const { data, error } = await createAdminClient()
    .from("stripe_events")
    .select("event_id, type, order_id, error")
    .in("type", PAID_EVENT_TYPES)
    .not("error", "is", null)
    .not("processed_at", "is", null)
    .is("resolved_at", null)
    .gte("received_at", new Date(now.getTime() - RETRY_DAYS * 24 * HOUR_MS).toISOString())
    .order("received_at", { ascending: false })
    .limit(100);
  if (error) {
    throw new Error(`stripe_events: ${error.message}`);
  }
  const summary = { sent: 0, failed: 0 };
  for (const event of data) {
    const outcome = await alertOrderIssue(event);
    if (outcome !== "skipped") {
      summary[outcome] += 1;
    }
  }
  return summary;
}

// ---------------------------------------------------------------------------------------------
// Dnevna usporedba sa Stripeom: plaćeno, a narudžba još čeka
// ---------------------------------------------------------------------------------------------

/** Webhook obično stigne za nekoliko sekundi; mlađe narudžbe još smiju čekati. */
const PENDING_MIN_AGE_MS = HOUR_MS;
const PENDING_MAX_AGE_MS = 14 * 24 * HOUR_MS;
const PENDING_LIMIT = 300;
/** Kad Stripe ne odgovara, ne pita se za svaku narudžbu posebno. */
const MAX_STRIPE_FAILURES = 3;

export type StripeCheckSummary = {
  checked: number;
  /** Naplaćeno u Stripeu, a kod nas još na čekanju. */
  paid: number;
  /** Upiti Stripeu i dojave koji nisu uspjeli. */
  failed: number;
};

/** Sesija koje pod sadašnjim ključem nema (npr. narudžba iz testnog načina) nije kvar. */
function isMissingSession(error: unknown): boolean {
  return (error as { code?: unknown } | null)?.code === "resource_missing";
}

/** Webhook koji je za tu narudžbu stigao i odbio je: o tome je dojava već otišla, s razlogom. */
async function rejectedEvent(admin: Admin, orderId: string): Promise<{ resolved_at: string | null } | null> {
  const { data } = await admin
    .from("stripe_events")
    .select("resolved_at")
    .eq("order_id", orderId)
    .in("type", PAID_EVENT_TYPES)
    .not("error", "is", null)
    .not("processed_at", "is", null)
    .order("resolved_at", { nullsFirst: true })
    .limit(1);
  return data?.[0] ?? null;
}

/**
 * Popis narudžbi čita se jednom, a upiti Stripeu traju: narudžba koju je kupac platio u međuvremenu već je
 * ispunjena, i o njoj se ne javlja.
 */
async function stillPending(admin: Admin, orderId: string): Promise<boolean> {
  const { data, error } = await admin.from("orders").select("status").eq("id", orderId).maybeSingle();
  if (error) {
    throw new Error(`orders: ${error.message}`);
  }
  return data?.status === "pending";
}

/** Null kad naplata nije podešena. */
export async function checkPendingOrders(now: Date = new Date()): Promise<StripeCheckSummary | null> {
  const stripe = isCheckoutConfigured() ? getStripe() : null;
  if (!stripe) {
    return null;
  }
  const admin = createAdminClient();
  const { data: orders, error } = await admin
    .from("orders")
    .select("id, email, created_at, stripe_checkout_session_id")
    .eq("status", "pending")
    .not("stripe_checkout_session_id", "is", null)
    .lte("created_at", new Date(now.getTime() - PENDING_MIN_AGE_MS).toISOString())
    .gte("created_at", new Date(now.getTime() - PENDING_MAX_AGE_MS).toISOString())
    .order("created_at", { ascending: false })
    .limit(PENDING_LIMIT);
  if (error) {
    throw new Error(`orders: ${error.message}`);
  }
  const summary: StripeCheckSummary = { checked: 0, paid: 0, failed: 0 };
  let stripeFailures = 0;
  for (const order of orders) {
    let session: Stripe.Checkout.Session;
    try {
      session = await stripe.checkout.sessions.retrieve(
        order.stripe_checkout_session_id as string,
        {},
        { timeout: 10_000, maxNetworkRetries: 1 },
      );
    } catch (failure) {
      if (isMissingSession(failure)) {
        continue;
      }
      summary.failed += 1;
      stripeFailures += 1;
      console.error(
        `[stripe-provjera] sesija nije pročitana (narudžba ${order.id})`,
        failure instanceof Error ? failure.message : failure,
      );
      if (stripeFailures >= MAX_STRIPE_FAILURES) {
        break;
      }
      continue;
    }
    summary.checked += 1;
    if (session.payment_status !== "paid" || !(await stillPending(admin, order.id))) {
      continue;
    }
    const rejected = await rejectedEvent(admin, order.id);
    if (rejected?.resolved_at) {
      // Admin je slučaj već riješio (npr. vraćen novac); narudžba ostaje na čekanju, ali više ne traži pažnju.
      continue;
    }
    summary.paid += 1;
    console.error(`[stripe-provjera] plaćeno, a narudžba čeka (narudžba ${order.id}, sesija ${session.id})`);
    if (rejected) {
      continue;
    }
    const t = checkout.unfulfilledNotice;
    const amount = formatEuro(session.amount_total ?? 0);
    const email = session.customer_details?.email ?? order.email;
    const outcome = await alertOwner(
      `stripe-placeno:${order.id}`,
      {
        subject: fill(t.subject, { amount }),
        heading: t.heading,
        paragraphs: [
          t.intro,
          fill(checkout.ownerNotice.amount, { amount }),
          email ? fill(checkout.ownerNotice.buyer, { email }) : checkout.ownerNotice.noBuyer,
          fill(t.created, { time: formatMoment(order.created_at) }),
          fill(t.order, { id: order.id }),
          fill(t.session, { id: session.id }),
          t.action,
        ],
        button: { label: t.cta, path: `/admin/narudzbe/${order.id}` },
        footnote: t.footnote,
      },
      LIMITS,
    );
    if (outcome === "failed") {
      summary.failed += 1;
    }
  }
  return summary;
}
