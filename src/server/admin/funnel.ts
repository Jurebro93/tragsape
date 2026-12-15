import "server-only";
import { createSessionClient } from "@/server/supabase/session";
import { must, mustCount } from "./queries";

/** Lijevak i atribucija iz `funnel_events`. Događaji nemaju identifikatore posjetitelja. */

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

export type FunnelReport = { steps: FunnelStepCount[]; attribution: AttributionRow[]; meadow: MeadowFunnel };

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

  const eventSteps = FUNNEL_STEPS.filter((step) => step !== "opened");
  const [counts, attribution, views, trails, , meadowDrafts] = await Promise.all([
    Promise.all(
      eventSteps.map(async (step) =>
        mustCount(
          await supabase
            .from("funnel_events")
            .select("id", { count: "exact", head: true })
            .eq("name", step)
            .gte("occurred_at", since),
          `lijevak: ${step}`,
        ),
      ),
    ),
    supabase.rpc("admin_attribution_report", { p_since: since }),
    supabase.from("page_views_daily").select("page, views").gte("day", sinceDay),
    supabase.rpc("admin_meadow_funnel", { p_since: since }),
    Promise.resolve(null),
    supabase
      .from("funnel_events")
      .select("id", { count: "exact", head: true })
      .eq("name", "draft_started")
      .eq("attribution->>iz", "livada")
      .gte("occurred_at", since),
  ]);
  const opened = (page: string) => must(views, "otvaranja").filter((row) => row.page === page).reduce((sum, row) => sum + row.views, 0);
  const byStep = new Map<FunnelStep, number>([["opened", opened("/izradi")]]);
  eventSteps.forEach((step, index) => byStep.set(step, counts[index]));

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
      drafts: mustCount(meadowDrafts, "izrade s Livade"),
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
