import type { Metadata, Route } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { MemorialScreen } from "@/components/memorial/memorial-screen";
import { WizardFrame } from "@/components/wizard/frame";
import { PreviewSwitcher } from "@/components/wizard/preview-switcher";
import { PaidDraftPanel, PublishPanel, type RepeatPrice } from "@/components/wizard/publish-panel";
import { checkMemorialPromoAction, trackMemorialCardAction } from "@/app/izradi/checkout-actions";
import { promoFromQuery, summarizeReview, type PlaceholderKey } from "./summary";
import { ButtonLink } from "@/components/ui/button";
import { isPaid, type MemorialView } from "@/lib/memorial";
import { wizard } from "@/messages/hr/wizard";
import { getViewer, type Viewer } from "@/server/auth";
import { isCheckoutConfigured, quoteCart } from "@/server/checkout/create";
import { getPreviewView } from "@/server/memorials/access";
import { createSessionClient } from "@/server/supabase/session";

export const metadata: Metadata = { title: wizard.steps[2], robots: { index: false } };

async function loadPrices() {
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
  // Portret se nudi samo dok je uključen u cjeniku.
  return memorial !== undefined
    ? {
        memorial: memorial.unit_amount_cents,
        memorialPortrait: memorialPortrait?.unit_amount_cents ?? null,
        base: { memorial: memorial.base_amount_cents, memorialPortrait: memorialPortrait?.base_amount_cents ?? null },
      }
    : null;
}

/**
 * Popust za sljedeći plaćeni spomen, izračunat istom funkcijom kao i narudžba, da gumb „Plati” pokaže
 * iznos koji će Stripe stvarno naplatiti. Null kad popusta nema ili se ne može izračunati.
 */
async function repeatPrice(viewer: Viewer, memorialId: string, productKey: "memorial" | "memorial_portrait"): Promise<RepeatPrice | null> {
  const result = await quoteCart({ viewer, items: [{ kind: "memorial", productKey, memorialId, publish: true }] });
  const line = result.ok ? result.quote.lines[0] : undefined;
  return line?.discountReason === "repeat"
    ? { totalCents: line.totalCents, pct: Math.round((line.discountCents * 100) / line.unitAmountCents) }
    : null;
}

/**
 * Mjesta Memorijala koja su u ovom nacrtu još prazna: mirni okviri bez ikakvog sadržaja, s
 * poveznicom na izmišljeni primjer. U spomen stvarnog ljubimca ništa se ne izmišlja.
 */
function EmptyPlaces({ places }: { places: PlaceholderKey[] }) {
  if (places.length === 0) {
    return null;
  }
  const t = wizard.review.placeholders;
  return (
    <section className="flex flex-col gap-3 border-t-2 border-line bg-white px-5 py-6">
      <div className="flex flex-col gap-1">
        <h2 className="text-xl font-extrabold">{t.title}</h2>
        <p className="text-[15px] text-plum-soft">{t.intro}</p>
      </div>
      <ul className="flex flex-col gap-2.5">
        {places.map((key) => (
          <li key={key} className="flex flex-col gap-0.5 rounded-2xl border-2 border-dashed border-line px-4 py-3">
            <span className="font-bold">{t[key].title}</span>
            <span className="text-[15px] text-plum-soft">{t[key].body}</span>
          </li>
        ))}
      </ul>
      <Link
        href="/primjer"
        className="inline-flex min-h-11 items-center self-start text-[15px] font-bold text-teal underline underline-offset-4"
      >
        {t.example}
      </Link>
    </section>
  );
}

async function Content({ params, searchParams }: Pick<PageProps<"/izradi/[id]/pregled">, "params" | "searchParams">) {
  const [{ id }, query] = await Promise.all([params, searchParams]);
  if (!/^[0-9a-f-]{36}$/i.test(id)) {
    notFound();
  }
  // Kod iz ponude e-mailom. Ova stranica nije praćena (`trackingAllowedPath`), pa smije stajati u adresi.
  const promo = promoFromQuery(query.kod);
  const signIn = `/prijava?dalje=${encodeURIComponent(`/izradi/${id}/pregled${promo ? `?kod=${encodeURIComponent(promo)}` : ""}`)}` as Route;
  const viewer = await getViewer();
  if (!viewer) {
    // Poveznica otvorena bez sesije (npr. iz e-maila na drugom uređaju): prijava kodom pa povratak ovamo.
    redirect(signIn);
  }
  const [view, prices] = await Promise.all([getPreviewView(id), loadPrices()]);
  if (!view) {
    // Anonimna sesija nema ovaj spomen, a s kodom iz e-maila preglednik može biti prijavljen drugim
    // računom: oboje rješava prijava. Prijavljenom korisniku bez prava spomen ne postoji.
    if (viewer.isAnonymous || promo) {
      redirect(signIn);
    }
    notFound();
  }
  if (isPaid(view.memorial.tier) && view.memorial.status === "published") {
    redirect(`/moji-ljubimci/${id}`);
  }
  let available: { id: string; tier: "memorial" | "portrait" } | null = null;
  if (!viewer.isAnonymous && view.memorial.tier === "free") {
    const supabase = await createSessionClient();
    const { data } = await supabase
      .from("entitlements")
      .select("id, tier")
      .eq("owner_id", viewer.id)
      .eq("status", "available")
      .order("created_at", { ascending: true })
      .limit(1);
    if (data && data.length > 0) {
      available = { id: data[0].id, tier: data[0].tier === "portrait" ? "portrait" : "memorial" };
    }
  }
  const alreadyPublished = view.memorial.status === "published";
  const checkoutReady = isCheckoutConfigured();
  const summary = summarizeReview(view);
  const tier = view.memorial.tier;
  const priced =
    prices && !isPaid(tier) && !available
      ? {
          ...prices,
          repeat: {
            memorial: await repeatPrice(viewer, id, "memorial"),
            memorialPortrait: prices.memorialPortrait === null ? null : await repeatPrice(viewer, id, "memorial_portrait"),
          },
        }
      : prices;
  // Cijena s kodom računa se na poslužitelju i stoji uz paket čim se stranica otvori.
  const initialPromo =
    promo && prices && checkoutReady && !available && !isPaid(tier)
      ? { code: promo, check: await checkMemorialPromoAction(id, "memorial", promo) }
      : null;
  const paidView: MemorialView = { ...view, memorial: { ...view.memorial, tier: "memorial" } };
  return (
    <WizardFrame
      step={3}
      memorialId={id}
      heading={alreadyPublished ? wizard.review.upgrade.heading : wizard.review.heading}
    >
      <div className="-mt-2 flex items-center justify-between gap-3">
        <p className="text-plum-soft">{alreadyPublished ? wizard.review.upgrade.intro : wizard.review.intro}</p>
        <ButtonLink href={`/izradi/${id}/prica`} variant="quiet" className="shrink-0">
          {wizard.review.edit}
        </ButtonLink>
      </div>
      <PreviewSwitcher
        freeLabel={wizard.review.free.name}
        paidLabel={wizard.review.paid.memorial}
        initialPaid={alreadyPublished}
        onPaidShown={trackMemorialCardAction.bind(null, view.memorial.id)}
        free={<MemorialScreen view={view} mode="preview" />}
        paid={
          isPaid(view.memorial.tier) ? null : (
            <>
              <MemorialScreen view={paidView} mode="preview" />
              <EmptyPlaces places={summary.empty} />
            </>
          )
        }
      />
      {tier !== "free" ? (
        <PaidDraftPanel memorialId={id} tier={tier} defaultVisibility={view.memorial.visibility} />
      ) : (
        <PublishPanel
          memorialId={id}
          canPublish={!viewer.isAnonymous}
          prices={priced}
          checkoutReady={checkoutReady}
          allowFree={!alreadyPublished}
          available={available}
          title={alreadyPublished ? wizard.review.upgrade.choose : wizard.review.choose}
          summary={summary}
          defaultVisibility={view.memorial.visibility}
          initialPromo={initialPromo}
        />
      )}
    </WizardFrame>
  );
}

export default function ReviewPage(props: PageProps<"/izradi/[id]/pregled">) {
  return (
    <Suspense
      fallback={
        <WizardFrame step={3} heading={wizard.review.heading}>
          <div className="min-h-96 rounded-3xl bg-white" />
        </WizardFrame>
      }
    >
      <Content params={props.params} searchParams={props.searchParams} />
    </Suspense>
  );
}
