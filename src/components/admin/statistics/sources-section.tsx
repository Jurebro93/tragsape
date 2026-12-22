import { Badge, EmptyState, Section } from "@/components/admin/ui";
import { formatEuro } from "@/lib/format";
import type { ComparedSource } from "@/lib/statistics";
import { formatCount, formatMetric } from "@/lib/statistics-text";
import { fill } from "@/lib/text";
import { adminStatistics } from "@/messages/hr/admin-statistics";

const t = adminStatistics.sources;

const COLUMNS = ["started", "published", "orders", "revenue"] as const;

const nameOf = (row: ComparedSource) => (row.detail ? fill(t.otherNamed, { name: row.detail }) : t.channels[row.channel]);

/** Izvor koji je u ovom razdoblju bez ijedne brojke, a prije ih je imao: stane u jedan redak. */
function goneText(row: ComparedSource): string {
  const numbers = (["started", "published", "orders"] as const)
    .filter((column) => (row.previous?.[column] ?? 0) > 0)
    .map((column) => fill(t.goneNumbers[column], { count: formatCount(row.previous?.[column] ?? 0) }));
  return fill(t.gone, { name: nameOf(row), numbers: numbers.join(" · ") });
}

/** Izvori posjeta s kampanjama. Popis umjesto široke tablice, da na mobitelu prihod ne ostane izvan zaslona. */
export function SourcesSection({ sources }: { sources: ComparedSource[] }) {
  const active = sources.filter((row) => COLUMNS.some((column) => row[column] > 0));
  const gone = sources.filter((row) => !active.includes(row));
  return (
    <Section title={t.title} description={t.description}>
      {active.length === 0 ? (
        <EmptyState>{t.empty}</EmptyState>
      ) : (
        <ul className="flex flex-col">
          {active.map((row) => (
            <li key={`${row.channel}|${row.detail ?? ""}`} className="flex flex-col gap-2 border-t border-line py-3 first:border-t-0 first:pt-0">
              <h3 className="text-lg font-extrabold [overflow-wrap:anywhere]">
                {nameOf(row)}
              </h3>
              <dl className="grid grid-cols-4 gap-2">
                {COLUMNS.map((column) => (
                  <div key={column} className="flex min-w-0 flex-col">
                    <dt className="text-[13px] text-plum-soft">{t.columns[column]}</dt>
                    <dd className="font-bold tabular-nums">{formatMetric(column, row[column])}</dd>
                    {row.previous && (row.previous[column] > 0 || row[column] > 0) ? (
                      <dd className="text-[13px] tabular-nums text-plum-soft">
                        {fill(adminStatistics.change.before, { value: formatMetric(column, row.previous[column]) })}
                      </dd>
                    ) : null}
                  </div>
                ))}
              </dl>
              {row.campaigns.some((campaign) => campaign.campaign !== null || campaign.paid) ? (
                <ul className="flex flex-col gap-1.5 border-l-2 border-line pl-3 text-[14px]">
                  {row.campaigns.map((campaign) => (
                    <li key={`${campaign.campaign ?? ""}|${campaign.paid}`} className="[overflow-wrap:anywhere]">
                      <span className="font-semibold">
                        {campaign.campaign ? fill(t.campaign, { name: campaign.campaign }) : t.noCampaign}
                      </span>{" "}
                      {campaign.paid ? <Badge>{t.ad}</Badge> : null}
                      <span className="block text-plum-soft">
                        {fill(t.line, {
                          started: formatCount(campaign.started),
                          published: formatCount(campaign.published),
                          orders: formatCount(campaign.orders),
                          revenue: formatEuro(campaign.revenue),
                        })}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : null}
            </li>
          ))}
        </ul>
      )}
      {gone.length > 0 ? (
        <div className="flex flex-col gap-1 border-t border-line pt-3 text-[15px]">
          <h3 className="font-bold">{t.goneTitle}</h3>
          <ul className="flex flex-col gap-0.5 text-plum-soft">
            {gone.map((row) => (
              <li key={`${row.channel}|${row.detail ?? ""}`} className="[overflow-wrap:anywhere]">
                {goneText(row)}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </Section>
  );
}
