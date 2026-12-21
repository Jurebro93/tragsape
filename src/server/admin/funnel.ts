import "server-only";
import { isOfferCountMeasured } from "@/lib/counted-pages";
import { createSessionClient } from "@/server/supabase/session";
import { must } from "./queries";

/**
 * Lijevak i atribucija iz `funnel_events`. Događaji nemaju identifikatore posjetitelja.
 *
 * Interni računi (uloga admin u `profiles` i adrese s `admin_emails`) se ne broje: korake, izvore i
 * tragove zbrajaju funkcije u bazi koje ih isključuju (`admin_funnel_counts`,
 * `admin_attribution_report`, `admin_meadow_funnel`). Otvaranja stranica nemaju vlasnika, pa ih
 * `/api/brojac` ne bilježi kad stranicu otvori prijavljeni admin.
 */

export const FUNNEL_PERIODS = [7, 30, 90] as const;
export type FunnelPeriod = (typeof FUNNEL_PERIODS)[number];
export const DEFAULT_FUNNEL_PERIOD: FunnelPeriod = 30;

/**
 * Koraci izrade redom. `opened` je broj otvaranja /izradi (brojač bez identifikatora), ostalo su
 * događaji po spomenu. Besplatna objava i naplata su dvije grane iza klika na Objavi/Plati.
 */
export const FUNNEL_STEPS = [
  "opened",
  "draft_started",
  "story_saved",
  "photo_added",
  "step_review",
  "email_entered",
  "published_free",
  "checkout_started",
  "paid",
  "email_confirmed",
] as const;
export type FunnelStep = (typeof FUNNEL_STEPS)[number];

/** S kojim se korakom uspoređuje koji: grane se uspoređuju s klikom na Objavi/Plati. */
const PARENT: Partial<Record<FunnelStep, FunnelStep>> = {
  draft_started: "opened",
  story_saved: "draft_started",
  photo_added: "draft_started",
  step_review: "draft_started",
  email_entered: "step_review",
  published_free: "email_entered",
  checkout_started: "email_entered",
  paid: "checkout_started",
};

export function parseFunnelPeriod(value: string): FunnelPeriod {
  return FUNNEL_PERIODS.find((period) => String(period) === value) ?? DEFAULT_FUNNEL_PERIOD;
}

export type FunnelStepCount = {
  step: FunnelStep;
  count: number;
  /** Udio u odnosu na prethodni korak (0–1 i više); null za prvi korak ili kad je prethodni nula. */
  conversion: number | null;
};

export type AttributionRow = {
  source: string;
  drafts: number;
  published: number;
  paidOrders: number;
  revenueCents: number;
};

export type MeadowFunnel = { opened: number; trails: number; confirmed: number; drafts: number };

/** Stranice ponude čija se otvaranja prikazuju u adminu, redom kojim ih posjetitelj obično vidi. */
export const OFFER_PAGES = ["/", "/primjer", "/cjenik", "/poklon", "/popust"] as const;
export type OfferPage = (typeof OFFER_PAGES)[number];

/**
 * Koliko se ponuda vidi: otvaranja stranica ponude i otvorena kartica Memorijala na pregledu.
 * `measured: false` znači da aplikacija tu brojku još ne šalje, pa nula nije podatak.
 */
export type OfferViews = {
  pages: Array<{ page: OfferPage; views: number; measured: boolean }>;
  memorialCardOpened: { count: number; measured: boolean };
};

export type FunnelReport = {
  steps: FunnelStepCount[];
  attribution: AttributionRow[];
  meadow: MeadowFunnel;
  offer: OfferViews;
};

/** Brojka iz odgovora `admin_meadow_funnel`; greška ili prazan odgovor daju nulu, ne rušeći stranicu. */
function meadowCount(result: { data: unknown; error: unknown }, key: "trails" | "confirmed"): number {
  const data = result.error ? null : (result.data as Record<string, unknown> | null);
  const value = Number(data?.[key] ?? 0);
  return Number.isFinite(value) ? value : 0;
}

export async function loadFunnel(days: FunnelPeriod): Promise<FunnelReport> {
  const supabase = await createSessionClient();
  const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();
  const sinceDay = since.slice(0, 10);

  const [counts, attribution, views, trails] = await Promise.all([
    supabase.rpc("admin_funnel_counts", { p_since: since }),
    supabase.rpc("admin_attribution_report", { p_since: since }),
    supabase.from("page_views_daily").select("page, views").gte("day", sinceDay),
    supabase.rpc("admin_meadow_funnel", { p_since: since }),
  ]);
  const opened = (page: string) => must(views, "otvaranja").filter((row) => row.page === page).reduce((sum, row) => sum + row.views, 0);
  const events = new Map(must(counts, "koraci lijevka").map((row) => [row.name, row]));
  const eventCount = (name: string) => Number(events.get(name)?.total ?? 0);
  const byStep = new Map<FunnelStep, number>([["opened", opened("/izradi")]]);
  for (const step of FUNNEL_STEPS) {
    if (step !== "opened") {
      byStep.set(step, eventCount(step));
    }
  }

  return {
    steps: FUNNEL_STEPS.map((step) => {
      const count = byStep.get(step) ?? 0;
      const parentCount =
        step === "email_confirmed"
          ? (byStep.get("published_free") ?? 0) + (byStep.get("paid") ?? 0)
          : PARENT[step]
            ? (byStep.get(PARENT[step]!) ?? 0)
            : 0;
      return { step, count, conversion: parentCount > 0 ? count / parentCount : null };
    }),
    meadow: {
      opened: opened("/livada"),
      trails: meadowCount(trails, "trails"),
      confirmed: meadowCount(trails, "confirmed"),
      drafts: Number(events.get("draft_started")?.from_meadow ?? 0),
    },
    offer: {
      pages: OFFER_PAGES.map((page) => ({ page, views: opened(page), measured: isOfferCountMeasured(page, opened(page)) })),
      memorialCardOpened: {
        count: eventCount("memorial_card_opened"),
        measured: isOfferCountMeasured("memorial_card_opened", eventCount("memorial_card_opened")),
      },
    },
    attribution: must(attribution, "atribucija").map((row) => ({
      source: row.source,
      drafts: Number(row.drafts),
      published: Number(row.published),
      paidOrders: Number(row.paid_orders),
      revenueCents: Number(row.revenue_cents),
    })),
  };
}
