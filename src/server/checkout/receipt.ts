import "server-only";
import { buildOrderReceipt } from "@/lib/order-notice";
import { checkout } from "@/messages/hr/checkout";
import { renderEmail } from "@/server/email/send";
import { sendOnce, type NoticeOutcome } from "@/server/email/service-notice";
import { env } from "@/server/env";
import { createAdminClient } from "@/server/supabase/admin";

/**
 * Potvrda kupcu e-mailom nakon plaćanja. Šalje se odmah po ispunjenju narudžbe, jednom po narudžbi
 * (`service_notices`, ključ `potvrda:<narudžba>`). Ako ne uspije ili je obrada prekinuta, dnevni je posao
 * pokuša poslati ponovno.
 */

type Admin = ReturnType<typeof createAdminClient>;

const MAX_ATTEMPTS = 5;
const RETRY_MINUTES = 60;
/** Potvrda starija od dva tjedna više nikome ne treba. */
const RETRY_DAYS = 14;
const DAY_MS = 24 * 60 * 60 * 1000;

/** Isti ključ slaže i `orders_awaiting_receipt` u bazi. */
const receiptKey = (orderId: string) => `potvrda:${orderId}`;

type ReceiptMemorial = { id: string; name: string | null; slug: string; status: string; visibility: string };

/**
 * Gumb u potvrdi. Javna adresa vodi na spomen; nacrt i nejavni spomen samo u račun, jer adresa e-maila
 * možda još nije potvrđena, a poveznica s ključem otvara spomen svakome.
 */
function receiptButton(
  lines: Array<{ kind: string; memorial_id: string | null }>,
  memorials: Map<string, ReceiptMemorial>,
  hasAccount: boolean,
): { label: string; url: string } | undefined {
  const t = checkout.receipt;
  const isPackage = (kind: string) => kind === "memorial" || kind === "upgrade";
  const ordered = [...lines].sort((a, b) => Number(isPackage(b.kind)) - Number(isPackage(a.kind)));
  for (const line of ordered) {
    const memorial = line.memorial_id ? memorials.get(line.memorial_id) : undefined;
    if (memorial?.status === "published" && memorial.visibility === "public") {
      return { label: t.openMemorial, url: `${env.siteUrl}/spomen/${memorial.slug}` };
    }
    if (isPackage(line.kind) && hasAccount) {
      return { label: t.myPets, url: `${env.siteUrl}/moji-ljubimci` };
    }
  }
  return undefined;
}

async function loadReceipt(admin: Admin, orderId: string) {
  const { data: order, error } = await admin
    .from("orders")
    .select("id, user_id, email, status, total_cents, discount_cents, promo_code_id, paid_at, withdrawal_waiver_at")
    .eq("id", orderId)
    .maybeSingle();
  if (error) {
    throw new Error(`orders: ${error.message}`);
  }
  if (!order || order.status !== "paid" || !order.email) {
    return null;
  }
  const lines = await admin
    .from("order_lines")
    .select("id, kind, product_key, memorial_id, meta")
    .eq("order_id", orderId)
    .order("position");
  if (lines.error) {
    throw new Error(`order_lines: ${lines.error.message}`);
  }
  const memorialIds = Array.from(new Set(lines.data.flatMap((line) => (line.memorial_id ? [line.memorial_id] : []))));
  const [promo, gifts, memorials] = await Promise.all([
    order.promo_code_id
      ? admin.from("promo_codes").select("code").eq("id", order.promo_code_id).maybeSingle()
      : { data: null, error: null },
    admin
      .from("gifts")
      .select("code, recipient_email, send_at")
      .in("order_line_id", lines.data.map((line) => line.id))
      .order("send_at"),
    admin.from("memorials").select("id, name, slug, status, visibility").in("id", memorialIds),
  ]);
  const failed = promo.error ?? gifts.error ?? memorials.error;
  if (failed) {
    throw new Error(`potvrda: ${failed.message}`);
  }
  return {
    order,
    email: order.email,
    lines: lines.data,
    promoCode: promo.data?.code ?? null,
    gifts: gifts.data ?? [],
    memorials: new Map((memorials.data ?? []).map((memorial) => [memorial.id, memorial])),
  };
}

/** Šalje potvrdu za plaćenu narudžbu ako još nije poslana. Nikad ne baca grešku. */
export async function sendOrderReceipt(orderId: string): Promise<NoticeOutcome> {
  try {
    const data = await loadReceipt(createAdminClient(), orderId);
    if (!data) {
      return "skipped";
    }
    const { order, lines, memorials } = data;
    const t = checkout.receipt;
    const { html, text } = renderEmail({
      heading: t.heading,
      paragraphs: buildOrderReceipt(
        {
          id: order.id,
          email: order.email,
          totalCents: order.total_cents,
          discountCents: order.discount_cents,
          promoCode: data.promoCode,
          paidAt: order.paid_at,
          waiverAt: order.withdrawal_waiver_at,
        },
        lines.map((line) => ({
          kind: line.kind,
          productKey: line.product_key,
          meta: line.meta,
          memorialName: line.memorial_id ? (memorials.get(line.memorial_id)?.name ?? null) : null,
        })),
        data.gifts.map((gift) => ({ code: gift.code, recipientEmail: gift.recipient_email, sendAt: gift.send_at })),
        env.siteUrl,
      ),
      button: receiptButton(lines, memorials, order.user_id !== null),
      footnote: t.footnote,
    });
    return await sendOnce(
      receiptKey(order.id),
      { to: data.email, subject: t.subject, html, text },
      { maxAttempts: MAX_ATTEMPTS, retryMinutes: RETRY_MINUTES },
    );
  } catch (error) {
    console.error(`[checkout] potvrda kupcu nije poslana (narudžba ${orderId})`, error);
    return "failed";
  }
}

/**
 * Dnevni posao: potvrde koje nakon plaćanja nisu otišle. Kad se posao ponovi nakon pola minute, potvrda koja
 * upravo nije uspjela čeka svoj razmak; i dalje se broji kao neposlana, da zapis posla ne kaže da je sve prošlo.
 */
export async function sendDueReceipts(now: Date = new Date(), limit = 100): Promise<{ sent: number; failed: number }> {
  const admin = createAdminClient();
  const { data, error } = await admin.rpc("orders_awaiting_receipt", {
    p_since: new Date(now.getTime() - RETRY_DAYS * DAY_MS).toISOString(),
    p_max_attempts: MAX_ATTEMPTS,
    p_limit: limit,
  });
  if (error) {
    throw new Error(`orders_awaiting_receipt: ${error.message}`);
  }
  const summary = { sent: 0, failed: 0 };
  for (const orderId of data ?? []) {
    const outcome = await sendOrderReceipt(orderId);
    if (outcome !== "skipped") {
      summary[outcome] += 1;
      continue;
    }
    const { data: waiting } = await admin
      .from("service_notices")
      .select("key")
      .eq("key", receiptKey(orderId))
      .is("sent_at", null)
      .not("failed_at", "is", null)
      .maybeSingle();
    if (waiting) {
      summary.failed += 1;
    }
  }
  return summary;
}
