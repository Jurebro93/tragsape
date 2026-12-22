import { formatDateTime, formatEuro } from "@/lib/format";
import { fill } from "@/lib/text";
import { checkout } from "@/messages/hr/checkout";

/** Stavka plaćene narudžbe kako je čita obavijest vlasniku servisa. */
export type NoticeLine = {
  kind: string;
  productKey: string | null;
  meta: unknown;
  memorialName: string | null;
};

export type NoticeOrder = {
  email: string | null;
  totalCents: number;
  discountCents: number;
  promoCode: string | null;
  paidAt: string | null;
};

type ProductKey = keyof typeof checkout.lines.products;
type GestureKind = keyof typeof checkout.lines.gestureKinds;
type GestureDuration = keyof typeof checkout.lines.gestureDurations;

function has<T extends object>(record: T, key: unknown): key is keyof T {
  return typeof key === "string" && Object.prototype.hasOwnProperty.call(record, key);
}

/** Naziv stavke, isti kao na Stripeovoj stranici za plaćanje; nepoznata stavka ostaje pod svojim ključem. */
export function noticeLineLabel(line: NoticeLine): string {
  const t = checkout.lines;
  const product = has(t.products, line.productKey) ? t.products[line.productKey as ProductKey] : null;
  let label: string;
  if (line.kind === "gift" && product) {
    label = fill(t.gift, { product });
  } else if (line.kind === "gesture" && has(t.gestureDurations, line.productKey)) {
    const kind = typeof line.meta === "object" && line.meta !== null ? (line.meta as { kind?: unknown }).kind : null;
    label = fill(t.gesture, {
      gesture: has(t.gestureKinds, kind) ? t.gestureKinds[kind as GestureKind] : "Gesta",
      duration: t.gestureDurations[line.productKey as GestureDuration],
    });
  } else {
    label = product ?? line.productKey ?? line.kind;
  }
  const name = line.memorialName?.replace(/\s+/g, " ").trim();
  return name ? fill(checkout.ownerNotice.itemForMemorial, { item: label, name }) : label;
}

/** Datum i sat u hrvatskoj zoni: „15. prosinca 2026. u 16:05". */
export function formatMoment(value: string): string {
  return new Intl.DateTimeFormat("hr-HR", {
    day: "numeric",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Europe/Zagreb",
  }).format(new Date(value));
}

/** Naslov i odlomci obavijesti o plaćenoj narudžbi. */
export function buildOrderNotice(order: NoticeOrder, lines: NoticeLine[]): { subject: string; paragraphs: string[] } {
  const t = checkout.ownerNotice;
  const amount = formatEuro(order.totalCents);
  const paragraphs = [
    order.promoCode && order.discountCents > 0
      ? fill(t.amountWithCode, { amount, code: order.promoCode, discount: formatEuro(order.discountCents) })
      : fill(t.amount, { amount }),
    fill(t.items, { items: lines.map(noticeLineLabel).join(", ") }),
    order.email ? fill(t.buyer, { email: order.email }) : t.noBuyer,
  ];
  if (order.paidAt) {
    paragraphs.push(fill(t.paidAt, { time: formatMoment(order.paidAt) }));
  }
  return { subject: fill(t.subject, { amount }), paragraphs };
}

export type ReceiptOrder = NoticeOrder & {
  id: string;
  /** Kad je kupac pristao na početak isporuke; null kad pristanak nije zatražen. */
  waiverAt: string | null;
};

export type ReceiptGift = { code: string; recipientEmail: string; sendAt: string };

/** Poklon zakazan barem minutu nakon plaćanja ide na odabrani dan; ostali odmah. */
const GIFT_NOW_TOLERANCE_MS = 60_000;

/**
 * Odlomci potvrde kupcu. Navodi samo ono što je zapisano uz narudžbu: bez ponude, i bez ijedne riječi o
 * računu osim da ova poruka to nije.
 */
export function buildOrderReceipt(
  order: ReceiptOrder,
  lines: NoticeLine[],
  gifts: ReceiptGift[],
  siteUrl: string,
): string[] {
  const t = checkout.receipt;
  const amount = formatEuro(order.totalCents);
  const discount = formatEuro(order.discountCents);
  const code = order.promoCode ?? "";
  let paid: string;
  if (order.totalCents === 0) {
    paid = code ? fill(t.freeWithCode, { amount, code }) : fill(t.free, { amount });
  } else if (order.discountCents > 0) {
    paid = code ? fill(t.amountWithCode, { amount, code, discount }) : fill(t.amountWithDiscount, { amount, discount });
  } else {
    paid = fill(t.amount, { amount });
  }
  const paragraphs = [t.intro, fill(t.items, { items: lines.map(noticeLineLabel).join(", ") }), paid];
  if (order.paidAt) {
    paragraphs.push(fill(t.paidAt, { time: formatMoment(order.paidAt) }));
  }
  paragraphs.push(fill(t.orderId, { id: order.id }));
  const paidAt = order.paidAt ? new Date(order.paidAt).getTime() : 0;
  for (const gift of gifts) {
    const later = new Date(gift.sendAt).getTime() > paidAt + GIFT_NOW_TOLERANCE_MS;
    paragraphs.push(
      later
        ? fill(t.giftLater, { recipient: gift.recipientEmail, date: formatDateTime(gift.sendAt) })
        : fill(t.giftNow, { recipient: gift.recipientEmail }),
      fill(t.giftCode, { code: gift.code, url: `${siteUrl}/poklon/${gift.code}` }),
    );
  }
  // Uz kod koji pokriva cijeli iznos obrazac ne traži pristanak, pa ga potvrda ne smije ni navesti.
  if (order.waiverAt && order.totalCents > 0) {
    paragraphs.push(fill(t.waiver, { time: formatMoment(order.waiverAt) }));
  }
  paragraphs.push(t.notInvoice);
  return paragraphs;
}

/** Objašnjenja poznatih razloga iz `stripe_events.error`; prazno kad razlog nije poznat. */
export function issueReasons(error: string): string[] {
  return Object.entries(checkout.issueNotice.reasons).flatMap(([key, text]) => (error.includes(key) ? [text] : []));
}
