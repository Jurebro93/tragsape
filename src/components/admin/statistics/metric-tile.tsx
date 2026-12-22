import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import type { Comparison, Metric, MetricSummary } from "@/lib/statistics";
import { changeText, formatMetric } from "@/lib/statistics-text";
import { fill } from "@/lib/text";
import { adminStatistics as t } from "@/messages/hr/admin-statistics";

const tones = {
  up: "bg-mint text-teal-deep",
  down: "bg-butter text-plum",
  same: "bg-line text-plum",
} as const;

/** Razlika prema prethodnom razdoblju: predznak i broj, pa prijašnja vrijednost. */
export function Change({ metric, comparison }: { metric: Metric; comparison: Comparison }) {
  const change = changeText(metric, comparison);
  if (change.tone === "none") {
    // Nema usporedbe: običan tekst, da se ne čita kao rast ili pad.
    return <span className="text-[14px] leading-snug text-plum-soft">{change.label}</span>;
  }
  return (
    <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[14px] text-plum-soft">
      <span className={cn("rounded-full px-2 py-0.5 text-[13px] font-bold", tones[change.tone])}>{change.label}</span>
      {change.before}
    </span>
  );
}

/** Pločica s glavnom brojkom, usporedbom i današnjim danom. */
export function MetricTile({ summary, label, children }: { summary: MetricSummary; label: string; children?: ReactNode }) {
  const { metric, value, today, comparison } = summary;
  const measured = value !== null || today !== null;
  return (
    <div className="flex min-w-0 flex-col gap-1 rounded-2xl border-2 border-line bg-white p-3.5">
      {/* Spojnica bez preloma iza crtice, da „e-mailovi” u uskoj pločici ostanu cijeli. */}
      <span className="text-[15px] leading-snug text-plum-soft">{label.replace(/-/g, "-\u2060")}</span>
      <span className="font-display text-2xl font-extrabold sm:text-3xl">{value === null ? t.none : formatMetric(metric, value)}</span>
      {measured ? <Change metric={metric} comparison={comparison} /> : <span className="text-[14px] text-plum-soft">{t.change.notYet}</span>}
      {today === null ? null : (
        <span className="text-[14px] text-plum-soft">{fill(t.change.today, { value: formatMetric(metric, today) })}</span>
      )}
      {children && measured ? <span className="text-[13px] leading-snug text-plum-soft">{children}</span> : null}
    </div>
  );
}
