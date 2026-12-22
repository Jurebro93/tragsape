import { formatEuro } from "@/lib/format";
import {
  MIN_STARTED_FOR_LOSS,
  type Comparison,
  type Day,
  type FunnelView,
  type Metric,
  type MetricSummary,
  type Trend,
  type TrendSummary,
} from "@/lib/statistics";
import { fill, plural } from "@/lib/text";
import { adminStatistics as t } from "@/messages/hr/admin-statistics";

/** Prikaz brojki statistike riječima: dani, razlike i rečenice sažetka. Čista logika, bez I/O. */

const count = new Intl.NumberFormat("hr-HR");
const weekday = new Intl.DateTimeFormat("hr-HR", { weekday: "short", timeZone: "UTC" });

export function formatCount(value: number): string {
  return count.format(value);
}

/** „15. 12." ili, uz godinu, „15. 12. 2026.", s nelomljivim razmacima da se datum ne prelomi. */
export function shortDay(day: Day, withYear = false): string {
  const [year, month, date] = day.split("-").map(Number);
  return withYear ? `${date}.\u00a0${month}.\u00a0${year}.` : `${date}.\u00a0${month}.`;
}

/** „pon 15. 12." */
export function weekdayDay(day: Day): string {
  return `${weekday.format(new Date(`${day}T00:00:00Z`)).replace(/\.$/, "")} ${shortDay(day)}`;
}

export function formatMetric(metric: Metric, value: number): string {
  return metric === "revenue" || metric === "refund_cents" ? formatEuro(value) : formatCount(value);
}

export type ChangeText = {
  tone: "up" | "down" | "same" | "none";
  /** „+4", „+35 %", „jednako" ili „mjeri se od 15. 12. 2026." */
  label: string;
  /** „prije 8"; null kad usporedbe nema. */
  before: string | null;
};

/** Razlika riječima: u komadima, a u postotku tek kad to dopušta `compare` (prethodna vrijednost barem 20). */
export function changeText(metric: Metric, comparison: Comparison): ChangeText {
  if (comparison.kind === "since") {
    // Zbroj otvorenja ima brojku i prije tog dana, ali se tada nisu brojile sve stranice.
    const [since, notYet] = metric === "views" ? [t.change.sinceAll, t.change.notYetAll] : [t.change.since, t.change.notYet];
    return {
      tone: "none",
      label: comparison.day === null ? notYet : fill(since, { day: shortDay(comparison.day, true) }),
      before: null,
    };
  }
  const before = fill(t.change.before, { value: formatMetric(metric, comparison.previous) });
  // Postotak zaokružen na nulu uz stvarnu razliku piše se u komadima, da ne piše „+0 %”.
  const size =
    comparison.percent !== null && comparison.percent !== 0
      ? fill(t.change.percent, { value: formatCount(Math.abs(comparison.percent)) })
      : formatMetric(metric, Math.abs(comparison.diff));
  if (comparison.diff === 0) {
    return { tone: "same", label: t.change.same, before };
  }
  return comparison.diff > 0
    ? { tone: "up", label: fill(t.change.up, { value: size }), before }
    : { tone: "down", label: fill(t.change.down, { value: size }), before };
}

function lowerFirst(value: string): string {
  return value.charAt(0).toLocaleLowerCase("hr") + value.slice(1);
}

function trendText(template: string, trend: Trend): string {
  return fill(template, {
    metric: lowerFirst(t.metrics[trend.metric]),
    current: formatCount(trend.current),
    previous: formatCount(trend.previous),
  });
}

function trendSentence(trends: TrendSummary): string {
  const s = t.summary;
  switch (trends.kind) {
    case "not_measured":
      return trends.since === null ? s.nothingMeasured : fill(s.notMeasured, { day: shortDay(trends.since, true) });
    case "too_little":
      return s.tooLittle;
    case "no_clear_change":
      return [s.noClearChange, trends.largest ? trendText(s.largest, trends.largest) : null].filter(Boolean).join(" ");
    case "changes":
      return [trends.up ? trendText(s.up, trends.up) : null, trends.down ? trendText(s.down, trends.down) : null]
        .filter(Boolean)
        .join(" ");
  }
}

function lossSentence(funnel: FunnelView, from: Day): string {
  const s = t.summary;
  const started = funnel.stages.find((stage) => stage.stage === "started")?.count ?? 0;
  if (funnel.from === null) {
    return s.lossNotMeasured;
  }
  // Lijevak se smije računati i od kasnijeg dana nego ostale brojke; tada to i piše, da se zbrojevi ne miješaju.
  const since = funnel.from > from ? fill(s.lossSince, { day: shortDay(funnel.from) }) : "";
  if (funnel.biggestLoss) {
    const { after, lost, of } = funnel.biggestLoss;
    const where = after === "photo" || after === "review" || after === "done" ? s.lossWhere[after] : "";
    return fill(s.loss, { where, lost: formatCount(lost), of: formatCount(of), since });
  }
  return started < MIN_STARTED_FOR_LOSS ? fill(s.lossTooFew, { count: formatCount(started), since }) : s.lossNone;
}

function moneySentence(orders: MetricSummary, revenue: MetricSummary, ordersFree: number): string {
  const s = t.summary;
  const paid = orders.value ?? 0;
  const previous = orders.comparison.kind === "change" ? orders.comparison.previous : null;
  const previousRevenue = revenue.comparison.kind === "change" ? revenue.comparison.previous : 0;
  if (paid === 0) {
    return fill(s.paidNone, { before: previous ? fill(s.paidNoneBefore, { orders: plural(previous, s.ordersShort) }) : "" });
  }
  return fill(ordersFree >= paid ? s.paidAllFree : s.paid, {
    orders: plural(paid, ordersFree >= paid ? s.ordersShort : s.orders),
    free: ordersFree > 0 ? fill(s.paidFree, { count: formatCount(ordersFree) }) : "",
    revenue: formatEuro(revenue.value ?? 0),
    before:
      previous === null
        ? ""
        : fill(s.paidBefore, { orders: plural(previous, s.ordersShort), revenue: formatEuro(previousRevenue) }),
  });
}

/** Sažetak: kretanje, gdje ljudi odustaju i novac. Uvijek tri kratke cjeline, izvedene samo iz brojki. */
export function summarySentences(input: {
  /** Prvi dan razdoblja. */
  from: Day;
  trends: TrendSummary;
  funnel: FunnelView;
  /** Koliko je plaćenih narudžbi bilo bez uplate (kod od 100 %). */
  ordersFree: number;
  orders: MetricSummary;
  revenue: MetricSummary;
}): string[] {
  return [
    trendSentence(input.trends),
    lossSentence(input.funnel, input.from),
    moneySentence(input.orders, input.revenue, input.ordersFree),
  ];
}
