import "server-only";
import { revalidateTag } from "next/cache";
import { buildOrderNotice } from "@/lib/order-notice";
import { fill } from "@/lib/text";
import { zagrebDayStart } from "@/lib/time";
import { checkout } from "@/messages/hr/checkout";
import { gift as giftTexts } from "@/messages/hr/gift";
import { escapeHtml, renderEmail, sendEmail, type EmailInput } from "@/server/email/send";
import { env } from "@/server/env";
import { MEADOW_TAG } from "@/server/meadow";
import { createAdminClient } from "@/server/supabase/admin";
import { sendOrderReceipt } from "./receipt";
import type { FulfilledGift, OrderEffects } from "./types";

const KNOWN_STATUSES = ["fulfilled", "already_paid", "refunded", "already_refunded"] as const;
const SEND_NOW_TOLERANCE_MS = 60_000;
const DAY_MS = 24 * 60 * 60 * 1000;
/** Koliko dana nakon zakazanog dana posao još pokušava poslati poklon; neispravna adresa se ne ponavlja zauvijek. */
const GIFT_RETRY_DAYS = 14;
/**
 * Plaćanje i povrat mijenjaju vidljivost, pa se zastarjeli zapis ne smije poslužiti ni jednom: uz
 * „max" bi prvi sljedeći posjet još dobio staru javnu stranicu spomena koji je već privatan.
 */
const NOW = { expire: 0 };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function textOrNull(value: unknown): string | null {
  return typeof value === "string" && value.trim() !== "" ? value : null;
}

/**
 * Čita JSON koji vraćaju `fulfill_order` i `refund_order`. Namjerno popustljivo: narudžba je
 * u tom trenutku već ispunjena u bazi, pa neočekivan oblik ne smije srušiti webhook.
 */
export function parseOrderEffects(value: unknown): OrderEffects {
  const root = isRecord(value) ? value : {};
  const status = KNOWN_STATUSES.find((known) => known === root.status) ?? "unknown";

  const memorialIds = new Set<string>();
  for (const entry of Array.isArray(root.memorials) ? root.memorials : []) {
    if (isRecord(entry) && typeof entry.memorial_id === "string") {
      memorialIds.add(entry.memorial_id);
    }
  }

  const gifts: FulfilledGift[] = [];
  for (const entry of Array.isArray(root.gifts) ? root.gifts : []) {
    if (!isRecord(entry)) {
      continue;
    }
    const code = textOrNull(entry.code);
    const recipientEmail = textOrNull(entry.recipient_email);
    if (!code || !recipientEmail) {
      continue;
    }
    gifts.push({
      code,
      tier: entry.tier === "portrait" ? "portrait" : "memorial",
      recipientEmail,
      recipientName: textOrNull(entry.recipient_name),
      buyerName: textOrNull(entry.buyer_name),
      message: textOrNull(entry.message),
    });
  }

  const issues: string[] = [];
  for (const entry of Array.isArray(root.issues) ? root.issues : []) {
    if (isRecord(entry) && typeof entry.issue === "string") {
      issues.push(typeof entry.line_id === "string" ? `${entry.issue}:${entry.line_id}` : entry.issue);
    }
  }

  return { status, memorialIds: Array.from(memorialIds), gifts, issues };
}

/**
 * Osvježava predmemoriju memorijala kojima se promijenio paket, objava ili geste, i zbroj
 * donacija. Greška se samo zapisuje: plaćanje je već provedeno, a predmemorija istječe sama.
 */
export function revalidateOrderTags(effects: OrderEffects): void {
  try {
    for (const memorialId of effects.memorialIds) {
      revalidateTag(`memorial:${memorialId}`, NOW);
    }
    revalidateTag("donations", "max");
    // Objava ili povrat mijenjaju i popise javnih spomena.
    revalidateTag("livada", NOW);
    revalidateTag("sitemap", NOW);
    // Spomen koji plaćanjem prestane biti javan gubi i cvijet na Livadi sjećanja; popis cvjetova i
    // stranica traga imaju vlastitu oznaku.
    revalidateTag(MEADOW_TAG, NOW);
  } catch (error) {
    console.error("[checkout] predmemorija nije osvježena", error);
  }
}

function singleLine(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}

/** Poklon-kartica u e-mailu: isti izgled kao `GiftCard`, u tablici da je prikažu i stariji klijenti. Radi i bez slika. */
function giftCardHtml(card: { tier: FulfilledGift["tier"]; recipient: string | null; buyer: string | null; message: string[] }): string {
  const c = giftTexts.card;
  const line = (label: string, value: string | null) =>
    value ? `<p style="margin:0;font-size:16px;line-height:1.5"><span style="color:#6B5560">${escapeHtml(label)}</span> <strong>${escapeHtml(value)}</strong></p>` : "";
  const message = card.message.length > 0 ? `<p style="margin:12px 0;font-size:18px;line-height:1.4">„${card.message.map(escapeHtml).join("<br>")}”</p>` : "";
  return (
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:8px 0 24px;border-collapse:separate;border:2px solid #F3E7D2;border-radius:24px;overflow:hidden;background:#FFFFFF">` +
    `<tr><td style="background:#FFE7A8"><img src="${escapeHtml(`${env.siteUrl}/brand/poklon-kartica.png`)}" width="416" alt="" style="display:block;width:100%;height:auto;border:0"></td></tr>` +
    `<tr><td style="padding:18px 22px 22px;color:#33242B"><p style="margin:0;font-size:14px;font-weight:bold;color:#A83A18">${escapeHtml(c.label)}</p>` +
    `<p style="margin:0;font-size:28px;line-height:1.2;font-weight:bold">${escapeHtml(c.tiers[card.tier])}</p>` +
    `<p style="margin:0 0 12px;font-size:14px;line-height:1.5;color:#6B5560">${escapeHtml(c.what)}</p>${message}${line(c.to, card.recipient)}${line(c.from, card.buyer)}</td></tr></table>`
  );
}

export function giftEmail(gift: FulfilledGift): EmailInput {
  const t = checkout.giftEmail;
  const buyer = gift.buyerName ? singleLine(gift.buyerName) : null;
  const recipient = gift.recipientName ? singleLine(gift.recipientName) : null;
  const message = (gift.message ?? "")
    .split(/\n+/)
    .map((line) => line.trim())
    .filter((line) => line !== "");

  const { html, text } = renderEmail({
    heading: t.heading,
    paragraphs: [
      recipient ? fill(t.greetingWithName, { name: recipient }) : t.greeting,
      buyer ? fill(t.introWithBuyer, { buyer }) : t.intro,
    ],
    insert: {
      html: giftCardHtml({ tier: gift.tier, recipient, buyer, message }),
      text: [t.tiers[gift.tier], ...(message.length > 0 ? [t.messageLabel, ...message] : [])],
    },
    button: { label: t.cta, url: `${env.siteUrl}/poklon/${gift.code}` },
    footnote: t.noRush,
  });

  return {
    to: gift.recipientEmail,
    subject: buyer ? fill(t.subjectWithBuyer, { buyer }) : t.subject,
    html,
    text,
  };
}

/**
 * Obavijest na info@tragsape.com (ORDER_NOTIFY_EMAIL) o plaćenoj narudžbi. Zove se jednom, kad je
 * narudžba prvi put ispunjena; narudžba od 0 € (kod od 100 %) nije naplaćena, pa se o njoj ne javlja.
 * Nikad ne baca grešku.
 */
export async function notifyOwnerOfPaidOrder(orderId: string): Promise<void> {
  try {
    const admin = createAdminClient();
    const { data: order, error } = await admin
      .from("orders")
      .select("email, status, total_cents, discount_cents, promo_code_id, paid_at")
      .eq("id", orderId)
      .maybeSingle();
    if (error) {
      throw new Error(error.message);
    }
    if (!order || order.status !== "paid" || order.total_cents <= 0) {
      return;
    }
    const [{ data: lines }, { data: promo }] = await Promise.all([
      admin.from("order_lines").select("kind, product_key, memorial_id, meta").eq("order_id", orderId).order("position"),
      order.promo_code_id
        ? admin.from("promo_codes").select("code").eq("id", order.promo_code_id).maybeSingle()
        : Promise.resolve({ data: null }),
    ]);
    const memorialIds = Array.from(new Set((lines ?? []).flatMap((line) => (line.memorial_id ? [line.memorial_id] : []))));
    const { data: memorials } = memorialIds.length
      ? await admin.from("memorials").select("id, name").in("id", memorialIds)
      : { data: [] as Array<{ id: string; name: string | null }> };
    const names = new Map((memorials ?? []).map((memorial) => [memorial.id, memorial.name]));

    const notice = buildOrderNotice(
      {
        email: order.email,
        totalCents: order.total_cents,
        discountCents: order.discount_cents,
        promoCode: promo?.code ?? null,
        paidAt: order.paid_at,
      },
      (lines ?? []).map((line) => ({
        kind: line.kind,
        productKey: line.product_key,
        meta: line.meta,
        memorialName: line.memorial_id ? (names.get(line.memorial_id) ?? null) : null,
      })),
    );
    const t = checkout.ownerNotice;
    const { html, text } = renderEmail({
      heading: t.heading,
      paragraphs: notice.paragraphs,
      button: { label: t.cta, url: `${env.siteUrl}/admin/narudzbe` },
      footnote: t.footnote,
    });
    await sendEmail({ to: env.orderNotifyEmail, subject: notice.subject, html, text });
  } catch (error) {
    console.error(`[checkout] obavijest o plaćenoj narudžbi nije poslana (narudžba ${orderId})`, error);
  }
}

/**
 * Radnje nakon što je narudžba ispunjena: obavijest o plaćenoj narudžbi, potvrda kupcu i e-mail
 * primatelju poklona.
 * Nikad ne baca grešku, jer neuspjela obavijest ne smije poništiti ispunjenu narudžbu.
 */
export async function afterOrderFulfilled(result: OrderEffects, orderId: string): Promise<void> {
  await notifyOwnerOfPaidOrder(orderId);
  await sendOrderReceipt(orderId);
  if (result.gifts.length === 0) {
    return;
  }
  try {
    const admin = createAdminClient();
    const { data, error } = await admin
      .from("gifts")
      .select("code, send_at, sent_at")
      .in(
        "code",
        result.gifts.map((gift) => gift.code),
      );
    if (error) {
      throw new Error(error.message);
    }
    const schedule = new Map((data ?? []).map((row) => [row.code, row]));
    // „Odmah" u bazi znači trenutak ispunjenja po njezinu satu; minuta tolerancije pokriva
    // razliku između sata baze i sata poslužitelja.
    const dueBefore = Date.now() + SEND_NOW_TOLERANCE_MS;

    for (const gift of result.gifts) {
      const row = schedule.get(gift.code);
      // Poklon zakazan za kasniji datum ostaje neposlan (sent_at prazan) i čeka zakazani posao;
      // već poslan se ne šalje ponovno.
      if (!row || row.sent_at || new Date(row.send_at).getTime() > dueBefore) {
        continue;
      }
      if (!(await sendEmail(giftEmail(gift)))) {
        // Bez oznake `sent_at` poklon ostaje dospio, pa ga zakazani posao pokuša poslati ponovno.
        console.error(`[checkout] poklon nije poslan, ponavlja ga zakazani posao (narudžba ${orderId})`);
        continue;
      }
      const { error: markError } = await admin
        .from("gifts")
        .update({ sent_at: new Date().toISOString() })
        .eq("code", gift.code)
        .is("sent_at", null);
      if (markError) {
        console.error(`[checkout] poklon nije označen kao poslan (narudžba ${orderId})`, markError.message);
      }
    }
  } catch (error) {
    console.error(`[checkout] obavijesti nakon plaćanja nisu poslane (narudžba ${orderId})`, error);
  }
}

/**
 * Šalje poklone kojima je došao zakazani dan, a još nisu poslani. Zove ga zakazani posao, jednom
 * dnevno ujutro, pa dospijeva sve što je zakazano za današnji dan u Zagrebu, bez obzira na sat.
 * Poklon se prvo označi kao poslan (uvjetno, dok je `sent_at` prazan), pa tek onda šalje:
 * dva istodobna pokretanja tako ne mogu poslati isti e-mail dvaput. Kad slanje ne uspije, oznaka se
 * poništava i poklon čeka sljedeće pokretanje.
 */
export async function sendDueGifts(now: Date = new Date(), limit = 100): Promise<{ sent: number; failed: number }> {
  const admin = createAdminClient();
  // Dan i pol nakon današnje ponoći uvijek pada u sutrašnji dan, i kad se pomiče sat.
  const tomorrow = zagrebDayStart(new Date(zagrebDayStart(now).getTime() + 1.5 * DAY_MS));
  const { data: due, error } = await admin
    .from("gifts")
    .select("id, code, buyer_name, recipient_name, recipient_email, message, entitlement_id")
    .lt("send_at", tomorrow.toISOString())
    .gte("send_at", new Date(now.getTime() - GIFT_RETRY_DAYS * DAY_MS).toISOString())
    .is("sent_at", null)
    .order("send_at", { ascending: true })
    .limit(limit);
  if (error) {
    throw new Error(`gifts: ${error.message}`);
  }
  let sent = 0;
  let failed = 0;
  for (const gift of due ?? []) {
    const { data: entitlement } = await admin
      .from("entitlements")
      .select("tier, status")
      .eq("id", gift.entitlement_id)
      .maybeSingle();
    if (!entitlement || entitlement.status === "revoked") {
      continue;
    }
    const claimedAt = new Date().toISOString();
    const { data: claimed } = await admin
      .from("gifts")
      .update({ sent_at: claimedAt })
      .eq("id", gift.id)
      .is("sent_at", null)
      .select("id");
    if (!claimed || claimed.length === 0) {
      continue;
    }
    const delivered = await sendEmail(
      giftEmail({
        code: gift.code,
        tier: entitlement.tier === "portrait" ? "portrait" : "memorial",
        recipientEmail: gift.recipient_email,
        recipientName: gift.recipient_name,
        buyerName: gift.buyer_name,
        message: gift.message,
      }),
    );
    if (delivered) {
      sent += 1;
      continue;
    }
    failed += 1;
    console.error(`[pokloni] poklon ${gift.id} nije poslan`);
    const { error: releaseError } = await admin
      .from("gifts")
      .update({ sent_at: null })
      .eq("id", gift.id)
      .eq("sent_at", claimedAt);
    if (releaseError) {
      console.error(`[pokloni] poklon ${gift.id} je ostao označen kao poslan`, releaseError.message);
    }
  }
  return { sent, failed };
}
