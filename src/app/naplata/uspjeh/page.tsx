import type { Metadata, Route } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { Suspense } from "react";
import { ArrowRightIcon } from "@/components/icons";
import { PageShell } from "@/components/site-chrome";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { formatEuro } from "@/lib/format";
import { fill } from "@/lib/text";
import { checkout } from "@/messages/hr/checkout";
import { getViewer } from "@/server/auth";
import { listMyMemorials } from "@/server/memorials/access";
import { createSessionClient } from "@/server/supabase/session";
import { memorialNextSteps, type NextStep } from "./next-steps";
import { PendingRefresher } from "./pending-refresher";
import { PurchaseTracker } from "@/components/consent/purchase-tracker";

export const metadata: Metadata = {
  title: checkout.success.metaTitle,
  robots: { index: false, follow: false },
};

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function StatusCard({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <Card className="flex flex-col gap-4">
      <h1 className="text-3xl font-extrabold">{title}</h1>
      {children}
    </Card>
  );
}

/** Zahvala koja ne otkriva ništa o narudžbi: za posjetitelja bez sesije ili tuđi broj narudžbe. */
function NeutralThanks() {
  const t = checkout.success.neutral;
  return (
    <StatusCard title={t.title}>
      <p>{t.body}</p>
      <ButtonLink href="/" variant="secondary">
        {t.home}
      </ButtonLink>
    </StatusCard>
  );
}

/** Sljedeći koraci za kupca Memorijala: što sada može dodati svom spomenu. Bez roka i bez požurivanja. */
function NextSteps({ steps }: { steps: NextStep[] }) {
  const t = checkout.success.nextSteps;
  return (
    <div className="flex flex-col gap-2.5 pt-1">
      <div className="flex flex-col gap-0.5">
        <h2 className="font-sans text-[17px] font-bold tracking-normal">{t.title}</h2>
        <p className="text-[15px] text-plum-soft">{t.intro}</p>
      </div>
      <ol className="flex flex-col gap-2">
        {steps.map((step) => {
          const text = (
            <span className="flex flex-col gap-0.5">
              <span className="font-bold">{t[step.key].title}</span>
              <span className="text-[15px] text-plum-soft">{t[step.key].body}</span>
              {step.href === null ? <span className="text-[14px] text-plum-soft">{t.afterConfirm}</span> : null}
            </span>
          );
          return (
            <li key={step.key}>
              {step.href === null ? (
                <div className="flex min-h-11 items-center rounded-2xl bg-white px-4 py-3">{text}</div>
              ) : (
                <Link
                  href={step.href as Route}
                  className="flex min-h-11 items-center justify-between gap-3 rounded-2xl bg-white px-4 py-3 text-plum no-underline hover:bg-vanilla"
                >
                  {text}
                  <ArrowRightIcon size={18} className="shrink-0 text-teal" />
                </Link>
              )}
            </li>
          );
        })}
      </ol>
    </div>
  );
}

/**
 * Stanje narudžbe. Ova stranica ništa ne ispunjava: samo čita ono što je webhook zapisao,
 * i to kroz RLS, pa kupac vidi isključivo vlastitu narudžbu.
 */
async function OrderStatus({ searchParams }: { searchParams: SearchParams }) {
  const { n } = await searchParams;
  const orderId = typeof n === "string" && UUID_PATTERN.test(n) ? n : null;
  const viewer = await getViewer();
  if (!viewer || !orderId) {
    return <NeutralThanks />;
  }

  const supabase = await createSessionClient();
  const [{ data: order }, { data: lines }] = await Promise.all([
    supabase.from("orders").select("id, status, total_cents").eq("id", orderId).maybeSingle(),
    supabase.from("order_lines").select("kind, memorial_id").eq("order_id", orderId).order("position"),
  ]);
  if (!order) {
    return <NeutralThanks />;
  }

  const t = checkout.success;

  if (order.status === "pending") {
    return (
      <StatusCard title={t.pending.title}>
        <p role="status">{t.pending.body}</p>
        <PendingRefresher slowText={t.pending.slow} />
      </StatusCard>
    );
  }

  if (order.status === "refunded") {
    return (
      <StatusCard title={t.refunded.title}>
        <p>{t.refunded.body}</p>
      </StatusCard>
    );
  }

  if (order.status !== "paid") {
    return (
      <StatusCard title={t.notPaid.title}>
        <p>{t.notPaid.body}</p>
      </StatusCard>
    );
  }

  const orderLines = lines ?? [];
  const orderedIds = new Set(orderLines.flatMap((line) => (line.memorial_id ? [line.memorial_id] : [])));
  // Poveznice vode samo na kupčeve memorijale; tuđi (geste) dobivaju samo rečenicu.
  const ownMemorials = orderedIds.size > 0 ? (await listMyMemorials()).filter((item) => orderedIds.has(item.id)) : [];
  // Sljedeći koraci stoje samo uz spomen za koji je u ovoj narudžbi kupljen paket.
  const boughtPackage = new Set(
    orderLines.flatMap((line) => (line.kind === "memorial" && line.memorial_id ? [line.memorial_id] : [])),
  );
  const hasGift = orderLines.some((line) => line.kind === "gift");
  const hasGesture = orderLines.some((line) => line.kind === "gesture");

  return (
    <StatusCard title={order.total_cents === 0 ? t.free.title : t.paid.title}>
      {order.total_cents > 0 ? <PurchaseTracker orderId={order.id} totalCents={order.total_cents} /> : null}
      <p>{order.total_cents === 0 ? t.free.body : t.paid.body}</p>
      {order.total_cents > 0 ? (
        <p className="font-bold">{fill(t.paid.total, { amount: formatEuro(order.total_cents) })}</p>
      ) : null}
      {viewer.isAnonymous && ownMemorials.length > 0 ? (
        <p className="rounded-2xl bg-butter px-4 py-3 text-[15px] font-medium">{t.paid.confirmEmail}</p>
      ) : null}
      {ownMemorials.length > 0 ? (
        <ul className="flex flex-col gap-3">
          {ownMemorials.map((item) => (
            <li key={item.id} className="flex flex-col gap-2 rounded-2xl bg-butter p-4">
              <span className="font-display text-xl font-extrabold [overflow-wrap:anywhere]">
                {item.name || t.paid.unnamedMemorial}
              </span>
              {/* Anonimni vlasnik dolazi u „Moji ljubimci” tek kad potvrdi adresu; do tada vidi sam spomen. */}
              <ButtonLink href={viewer.isAnonymous ? `/spomen/${item.slug}` : `/moji-ljubimci/${item.id}`}>
                {t.paid.openMemorial}
              </ButtonLink>
              {boughtPackage.has(item.id) ? <NextSteps steps={memorialNextSteps(item, viewer.isAnonymous)} /> : null}
            </li>
          ))}
        </ul>
      ) : null}
      {hasGift ? <p>{t.paid.giftNote}</p> : null}
      {hasGesture ? <p>{t.paid.gestureNote}</p> : null}
      {viewer.isAnonymous ? (
        <ButtonLink href="/" variant="secondary">
          {t.paid.home}
        </ButtonLink>
      ) : (
        <ButtonLink href="/moji-ljubimci" variant="secondary">
          {t.paid.myPets}
        </ButtonLink>
      )}
    </StatusCard>
  );
}

export default function CheckoutSuccessPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <PageShell>
      <Suspense
        fallback={
          <Card className="flex min-h-40 flex-col gap-4">
            <p role="status" className="text-plum-soft">
              {checkout.success.loading}
            </p>
          </Card>
        }
      >
        <OrderStatus searchParams={searchParams} />
      </Suspense>
    </PageShell>
  );
}
