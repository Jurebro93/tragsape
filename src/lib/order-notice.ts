import { formatEuro } from "@/lib/format";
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

function formatPaidAt(value: string): string {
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
    paragraphs.push(fill(t.paidAt, { time: formatPaidAt(order.paidAt) }));
  }
  return { subject: fill(t.subject, { amount }), paragraphs };
}
