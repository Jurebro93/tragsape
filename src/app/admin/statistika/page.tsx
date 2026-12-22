import type { Metadata } from "next";
import { Suspense } from "react";
import { ChartLegend, DayChart } from "@/components/admin/statistics/day-chart";
import { FunnelSection } from "@/components/admin/statistics/funnel-section";
import { Change, MetricTile } from "@/components/admin/statistics/metric-tile";
import { SourcesSection } from "@/components/admin/statistics/sources-section";
import { DataTable, EmptyState, FilterTabs, LoadingBlock, Note, NumTd, NumTh, PageHeader, RowLink, Section, Td, Th } from "@/components/admin/ui";
import { buttonClass } from "@/components/ui/button";
import { formatEuro } from "@/lib/format";
import { COUNTED_PAGES, COUNTED_SECTIONS } from "@/lib/counted-pages";
import { parseStatPeriod, STAT_PERIODS, summarizeMetric, viewWaves } from "@/lib/statistics";
import { formatCount, shortDay, summarySentences } from "@/lib/statistics-text";
import { fill, plural } from "@/lib/text";
import { adminStatistics as t } from "@/messages/hr/admin-statistics";
import { firstParam, type SearchParams } from "@/server/admin/queries";
import { loadStatistics, type Statistics } from "@/server/admin/statistics";
import { requireAdmin } from "@/server/auth";

export const metadata: Metadata = { title: t.title };

function Numbers({ statistics }: { statistics: Statistics }) {
  const { metrics, extras } = statistics;
  const d = t.numbers.details;
  const details = {
    views: null,
    started: null,
    published: null,
    trails: d.trails,
    orders: extras.ordersFree > 0 ? fill(d.free, { count: extras.ordersFree }) : null,
    revenue: [d.net, extras.refunds > 0 ? fill(d.refunded, { amount: formatEuro(extras.refundCents) }) : null].filter(Boolean).join(" · "),
    emails: d.emails,
    newsletter: extras.unsubscribed > 0 ? fill(d.unsubscribed, { count: extras.unsubscribed }) : null,
  };
  return (
    <Section title={t.numbers.title} description={t.numbers.note}>
      <div className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-4">
        {(Object.keys(details) as Array<keyof typeof details>).map((metric) => (
          <MetricTile key={metric} summary={metrics[metric]} label={t.metrics[metric]}>
            {details[metric]}
          </MetricTile>
        ))}
      </div>
    </Section>
  );
}

function Daily({ statistics }: { statistics: Statistics }) {
  const { series, window, counts } = statistics;
  const days = series[0].points.map((point) => point.day);
  const waves = viewWaves(counts).filter((wave) => wave.start !== null && series[0].waves.includes(wave.start));
  if (series.every((item) => item.points.every((point) => point.value === null))) {
    return (
      <Section title={t.daily.title}>
        <EmptyState>{t.daily.noData}</EmptyState>
      </Section>
    );
  }
  const waveNote =
    waves.length === 0
      ? null
      : [
          ...waves.map((wave) =>
            fill(t.daily.wave, {
              day: shortDay(wave.start ?? "", true),
              pages: wave.pages.map((page) => t.pages.names[page]).join(", "),
            }),
          ),
          t.daily.waveNote,
        ].join(" ");
  return (
    <Section title={t.daily.title} description={t.daily.description}>
      <ChartLegend missing={series.some((item) => item.points.some((point) => point.value === null))} waves={waves.length > 0} />
      <div className="grid gap-x-8 gap-y-6 lg:grid-cols-2">
        {series.map((item) => (
          <DayChart key={item.metric} series={item} today={window.today}>
            {item.metric === "views" && waveNote ? <p className="pt-2 text-[14px] text-plum-soft">{waveNote}</p> : null}
          </DayChart>
        ))}
      </div>
      <details>
        <summary className="min-h-11 cursor-pointer content-center font-bold">{t.daily.table}</summary>
        <DataTable className="min-w-[560px]">
          <caption className="sr-only">{t.daily.tableCaption}</caption>
          <thead>
            <tr>
              <Th>{t.daily.dayColumn}</Th>
              {series.map((item) => (
                <NumTh key={item.metric}>{t.metrics[item.metric]}</NumTh>
              ))}
            </tr>
          </thead>
          <tbody>
            {days
              .map((day, index) => (
                <tr key={day}>
                  <Td className="whitespace-nowrap">
                    {day === window.today ? fill(t.daily.todayPartial, { day: shortDay(day) }) : shortDay(day)}
                  </Td>
                  {series.map((item) => {
                    const value = item.points[index].value;
                    return <NumTd key={item.metric}>{value === null ? t.daily.notMeasured : formatCount(value)}</NumTd>;
                  })}
                </tr>
              ))
              .reverse()}
          </tbody>
        </DataTable>
      </details>
      <a href={`/admin/statistika/dnevno.csv?dana=${window.days}`} download className={buttonClass("secondary", "md", "self-start")}>
        {t.daily.download}
      </a>
    </Section>
  );
}

function Life({ statistics }: { statistics: Statistics }) {
  const { metrics, life } = statistics;
  return (
    <Section title={t.life.title}>
      <div className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-3">
        <MetricTile summary={metrics.candles} label={t.metrics.candles} />
        <MetricTile summary={metrics.candle_visitors} label={t.metrics.candle_visitors}>
          {t.life.visitorsNote}
        </MetricTile>
        <MetricTile summary={metrics.messages} label={t.metrics.messages}>
          {life.messagesPending > 0 ? plural(life.messagesPending, t.life.pending) : t.life.noPending}
        </MetricTile>
      </div>
      <p>
        {life.publishedNow > 0
          ? fill(t.life.lit, {
              lit: formatCount(life.everLit),
              published: formatCount(life.publishedNow),
              period: formatCount(life.litMemorials),
            })
          : t.life.noMemorials}
      </p>
      <p className="text-[14px] text-plum-soft">{t.life.returning}</p>
    </Section>
  );
}

function Pages({ statistics }: { statistics: Statistics }) {
  const { counts, window, articles } = statistics;
  const pages = [...COUNTED_PAGES, ...COUNTED_SECTIONS]
    .map((page) => ({ page, summary: summarizeMetric(counts, window, `views:${page}`) }))
    .sort((a, b) => (b.summary.value ?? -1) - (a.summary.value ?? -1));
  return (
    <Section title={t.pages.title} description={t.pages.description}>
      <ul className="flex flex-col">
        {pages.map(({ page, summary }) => (
          <li key={page} className="flex items-start justify-between gap-3 border-t border-line py-2.5 first:border-t-0">
            <span className="flex min-w-0 flex-col gap-1">
              {t.pages.names[page]}
              <Change metric={summary.metric} comparison={summary.comparison} />
            </span>
            <span className="flex shrink-0 flex-col gap-1 text-right">
              <span className="font-bold tabular-nums">{summary.value === null ? t.none : formatCount(summary.value)}</span>
              {summary.today === null ? null : (
                <span className="text-[14px] text-plum-soft">{fill(t.change.today, { value: formatCount(summary.today) })}</span>
              )}
            </span>
          </li>
        ))}
      </ul>
      <h3 className="text-lg font-extrabold">{t.pages.articlesTitle}</h3>
      {articles.length === 0 ? (
        <EmptyState>{t.pages.articlesEmpty}</EmptyState>
      ) : (
        <ol className="flex flex-col">
          {articles.map((article) => (
            <li key={article.slug} className="flex items-center justify-between gap-3 border-t border-line py-1.5 first:border-t-0">
              <RowLink href={`/vodic/${article.slug}`}>{article.title}</RowLink>
              <span className="shrink-0 font-bold tabular-nums">{formatCount(article.views)}</span>
            </li>
          ))}
        </ol>
      )}
    </Section>
  );
}

async function StatisticsData({ searchParams }: { searchParams: SearchParams }) {
  await requireAdmin("/admin/statistika");
  const days = parseStatPeriod(firstParam((await searchParams).dana));
  const statistics = await loadStatistics(days);
  const { window, metrics, trends, funnel, previousFunnel, sources, extras } = statistics;

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-2">
        <FilterTabs
          label={t.periodLabel}
          items={STAT_PERIODS.map((period) => ({
            href: `/admin/statistika?dana=${period}`,
            label: t.periods[period],
            current: period === days,
          }))}
        />
        <p className="text-[15px] text-plum-soft">
          {fill(t.range, {
            days,
            from: shortDay(window.current.from),
            to: shortDay(window.current.to, true),
            previousFrom: shortDay(window.previous.from),
            previousTo: shortDay(window.previous.to, true),
          })}{" "}
          {t.todayNote}
        </p>
      </div>

      <section aria-labelledby="ukratko" className="flex flex-col gap-2 rounded-3xl bg-butter p-5">
        <h2 id="ukratko" className="text-2xl font-extrabold">
          {t.summary.title}
        </h2>
        {summarySentences({
          from: window.current.from,
          trends,
          funnel,
          orders: metrics.orders,
          revenue: metrics.revenue,
          ordersFree: extras.ordersFree,
        }).map((sentence) => (
          <p key={sentence}>{sentence}</p>
        ))}
      </section>

      <Numbers statistics={statistics} />
      <Daily statistics={statistics} />
      <FunnelSection funnel={funnel} previous={previousFunnel} from={window.current.from} />
      <SourcesSection sources={sources} />
      <Life statistics={statistics} />
      <Pages statistics={statistics} />
      <Note>{t.internalNote}</Note>
    </div>
  );
}

export default function AdminStatisticsPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <>
      <PageHeader title={t.title} intro={t.intro} />
      <Suspense fallback={<LoadingBlock />}>
        <StatisticsData searchParams={searchParams} />
      </Suspense>
    </>
  );
}
