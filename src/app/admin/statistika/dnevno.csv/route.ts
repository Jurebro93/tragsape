import { CSV_METRICS, csvFile, csvRows, parseStatPeriod, type CsvMetric } from "@/lib/statistics";
import { adminStatistics as t } from "@/messages/hr/admin-statistics";
import { loadDayCounts } from "@/server/admin/statistics";
import { requireAdmin } from "@/server/auth";

const labels = Object.fromEntries(
  CSV_METRICS.map((metric): [CsvMetric, string] => {
    if (metric === "refund_cents") {
      return [metric, t.csv.refund];
    }
    if (metric === "revenue") {
      return [metric, t.csv.revenue];
    }
    return [
      metric,
      metric.startsWith("views:")
        ? t.csv.page.replace("{page}", t.pages.names[metric.slice("views:".length) as keyof typeof t.pages.names])
        : t.metrics[metric as keyof typeof t.metrics],
    ];
  }),
) as Record<CsvMetric, string>;

/** Brojke po danima za Excel. Samo admin; čita se funkcijom koja ulogu provjerava i u bazi. */
export async function GET(request: Request) {
  await requireAdmin("/admin/statistika");
  const days = parseStatPeriod(new URL(request.url).searchParams.get("dana") ?? "");
  const { window, counts } = await loadDayCounts(days);
  const body = csvFile(csvRows(counts, window, { day: t.csv.day, note: t.csv.note, today: t.csv.today, metrics: labels }));
  return new Response(body, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="statistika-${window.current.from}-${window.today}.csv"`,
      "Cache-Control": "private, no-store",
    },
  });
}
