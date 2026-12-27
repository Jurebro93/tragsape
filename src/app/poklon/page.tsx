import type { Metadata } from "next";
import { Suspense } from "react";
import { EmailCodeForm } from "@/components/auth/email-code-form";
import { GiftCard } from "@/components/gift/gift-card";
import { GiftForm } from "@/components/gift/gift-form";
import { PageBeacon } from "@/components/page-beacon";
import { PageShell } from "@/components/site-chrome";
import { GiftMessageCarry } from "@/components/tools/gift-message-carry";
import { Card } from "@/components/ui/card";
import { formatEuro } from "@/lib/format";
import { fill } from "@/lib/text";
import { zagrebDay } from "@/lib/time";
import { common } from "@/messages/hr/common";
import { gift } from "@/messages/hr/gift";
import { getViewer } from "@/server/auth";
import { getProducts } from "@/server/catalog";
import { isCheckoutConfigured } from "@/server/checkout/create";
import { createSessionClient } from "@/server/supabase/session";

export const metadata: Metadata = {
  title: gift.title,
  description: gift.metaDescription,
  alternates: { canonical: "/poklon" },
};

/** Obrazac ovisi o prijavi i cijenama, pa se učitava nakon statičnog dijela stranice. */
async function Purchase() {
  const viewer = await getViewer();
  if (!isCheckoutConfigured()) {
    return <p className="rounded-3xl bg-butter px-5 py-4 font-medium">{gift.form.notConfigured}</p>;
  }
  if (!viewer || viewer.isAnonymous) {
    return (
      <Card className="flex flex-col gap-4">
        <div className="flex flex-col gap-1.5">
          <h2 className="text-2xl font-extrabold">{gift.signIn.title}</h2>
          <p className="text-plum-soft">{gift.signIn.body}</p>
        </div>
        <GiftMessageCarry waiting />
        <EmailCodeForm next="/poklon" />
      </Card>
    );
  }
  const supabase = await createSessionClient();
  const { data } = await supabase
    .from("products")
    .select("key, unit_amount_cents, base_amount_cents")
    // Admin kroz RLS vidi i isključene proizvode; ponuditi se smije samo ono što je u prodaji.
    .eq("active", true)
    .in("key", ["memorial", "memorial_portrait"]);
  const byKey = new Map((data ?? []).map((row) => [row.key, row]));
  const memorial = byKey.get("memorial");
  const memorialPortrait = byKey.get("memorial_portrait");
  return (
    <>
      <GiftMessageCarry />
      <GiftForm
        today={zagrebDay()}
        prices={
          memorial !== undefined
            ? {
                memorial: memorial.unit_amount_cents,
                memorialPortrait: memorialPortrait?.unit_amount_cents ?? null,
                base: { memorial: memorial.base_amount_cents, memorialPortrait: memorialPortrait?.base_amount_cents ?? null },
              }
            : null
        }
      />
    </>
  );
}

/** Cijena Memorijala s baznom cijenom, vidljiva i prije prijave. Iznosi su iz predmemoriranog cjenika. */
async function GiftPrice() {
  const products = await getProducts();
  if (!products.memorial) {
    return null;
  }
  return (
    <p className="flex flex-col rounded-3xl bg-white px-5 py-4 leading-snug">
      <span className="flex items-baseline justify-between gap-3 font-bold">
        <span>{gift.price.label}</span>
        <span className="font-display text-2xl font-extrabold">{formatEuro(products.memorial.unitAmountCents)}</span>
      </span>
      <span className="text-[13px] text-plum-soft">{gift.price.note}</span>
      <span className="text-[13px] text-plum-soft">
        {fill(common.price.base, { amount: formatEuro(products.memorial.baseAmountCents) })}
      </span>
    </p>
  );
}

export default function GiftPage() {
  return (
    <PageShell headerTone="butter">
      <div className="flex flex-col gap-6">
        <div className="flex flex-col gap-3">
          <h1 className="text-4xl font-extrabold">{gift.title}</h1>
          <p className="text-lg">{gift.intro}</p>
        </div>
        <figure className="flex flex-col gap-2">
          <GiftCard tier="memorial" preview />
          <figcaption className="px-1 text-[15px] text-plum-soft">{gift.card.exampleLabel}</figcaption>
        </figure>
        <GiftPrice />
        <Card className="flex flex-col gap-3">
          <h2 className="text-2xl font-extrabold">{gift.how.title}</h2>
          <ol className="flex flex-col gap-3">
            {gift.how.steps.map((step, index) => (
              <li key={step} className="flex gap-3">
                <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-sun font-bold">
                  {index + 1}
                </span>
                <span className="pt-1">{step}</span>
              </li>
            ))}
          </ol>
        </Card>
        <Suspense fallback={<Card className="min-h-64" />}>
          <Purchase />
        </Suspense>
      </div>
      <PageBeacon page="/poklon" />
    </PageShell>
  );
}
