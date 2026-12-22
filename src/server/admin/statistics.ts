import "server-only";
import {
  buildFunnel,
  CHART_METRICS,
  compareSources,
  daySeries,
  rangeTotal,
  readDayCounts,
  readPeriodDetails,
  statWindow,
  summarizeMetric,
  summarizeTrends,
  type ComparedSource,
  type DayCounts,
  type DaySeries,
  type FunnelView,
  type Metric,
  type MetricSummary,
  type PeriodDetails,
  type StatPeriod,
  type StatWindow,
  type TrendSummary,
} from "@/lib/statistics";
import { zagrebDay } from "@/lib/time";
import { createSessionClient } from "@/server/supabase/session";
import { must } from "./queries";

/**
 * Statistika za admina. Sve brojke daju dvije funkcije u bazi koje same provjeravaju ulogu admin i
 * isključuju interne račune: jedna zbraja po danu, druga daje izvore, lijevak i stanje za razdoblje.
 */

/** Mjere glavnih pločica, sažetka i odjeljka o životu na stranici. */
const SUMMARY_METRICS = [
  "views",
  "started",
  "published",
  "trails",
  "orders",
  "revenue",
  "emails",
  "newsletter",
  "candles",
  "candle_visitors",
  "messages",
] as const satisfies readonly Metric[];
export type SummaryMetric = (typeof SUMMARY_METRICS)[number];

export type Statistics = {
  window: StatWindow;
  counts: DayCounts;
  metrics: Record<SummaryMetric, MetricSummary>;
  /** Što je jasno poraslo ili palo, za sažetak. */
  trends: TrendSummary;
  series: DaySeries[];
  funnel: FunnelView;
  /** Isti lijevak za prethodno razdoblje; null kad ono nije cijelo izmjereno. */
  previousFunnel: FunnelView | null;
  sources: ComparedSource[];
  life: PeriodDetails["life"];
  articles: PeriodDetails["articles"];
  /** Zbrojevi razdoblja koji stoje kao napomena uz pločicu. */
  extras: { ordersFree: number; refunds: number; refundCents: number; unsubscribed: number };
};

type Rpc = Awaited<ReturnType<typeof createSessionClient>>;

async function readDays(supabase: Rpc, from: string, to: string): Promise<DayCounts> {
  return readDayCounts(must(await supabase.rpc("admin_statistics_days", { p_from: from, p_to: to }), "brojke po danima"));
}

/** Samo brojke po danima, za CSV. */
export async function loadDayCounts(days: StatPeriod): Promise<{ window: StatWindow; counts: DayCounts }> {
  const supabase = await createSessionClient();
  const window = statWindow(zagrebDay(), days);
  return { window, counts: await readDays(supabase, window.current.from, window.today) };
}

export async function loadStatistics(days: StatPeriod): Promise<Statistics> {
  const supabase = await createSessionClient();
  const window = statWindow(zagrebDay(), days);
  const { current, previous, today } = window;
  const [counts, now, before] = await Promise.all([
    readDays(supabase, previous.from, today),
    supabase.rpc("admin_statistics_period", { p_from: current.from, p_to: current.to }),
    supabase.rpc("admin_statistics_period", { p_from: previous.from, p_to: previous.to }),
  ]);
  const details = readPeriodDetails(must(now, "izvori i lijevak"));
  const earlier = readPeriodDetails(must(before, "izvori i lijevak prethodnog razdoblja"));

  const metrics = Object.fromEntries(
    SUMMARY_METRICS.map((metric) => [metric, summarizeMetric(counts, window, metric)]),
  ) as Record<SummaryMetric, MetricSummary>;
  const funnelOf = (period: PeriodDetails, to: string): FunnelView =>
    buildFunnel(
      period.funnelFrom,
      period.funnelFrom ? rangeTotal(counts, "views:/izradi", { from: period.funnelFrom, to }) : 0,
      period.funnel,
    );

  return {
    window,
    counts,
    metrics,
    trends: summarizeTrends(Object.values(metrics)),
    series: CHART_METRICS.map((metric) => daySeries(counts, window, metric)),
    funnel: funnelOf(details, current.to),
    previousFunnel: earlier.funnelFrom === previous.from ? funnelOf(earlier, previous.to) : null,
    sources: compareSources(details.sources, metrics.started.comparison.kind === "change" ? earlier.sources : null),
    life: details.life,
    articles: details.articles,
    extras: {
      ordersFree: rangeTotal(counts, "orders_free", current),
      refunds: rangeTotal(counts, "refunds", current),
      refundCents: rangeTotal(counts, "refund_cents", current),
      unsubscribed: rangeTotal(counts, "unsubscribed", current),
    },
  };
}
