import { Badge, EmptyState, Section } from "@/components/admin/ui";
import type { FunnelView } from "@/lib/statistics";
import { MIN_SHARE_BASE, MIN_STARTED_FOR_LOSS } from "@/lib/statistics";
import { formatCount, shortDay } from "@/lib/statistics-text";
import { fill } from "@/lib/text";
import { adminStatistics } from "@/messages/hr/admin-statistics";

const t = adminStatistics.funnel;

const percent = (share: number) => formatCount(Math.round(share * 100));

/** Put od otvaranja Izradi do objave ili plaćanja, s najvećim gubitkom i podjelom po ulazu. */
export function FunnelSection({ funnel, previous, from }: { funnel: FunnelView; previous: FunnelView | null; from: string }) {
  if (funnel.from === null) {
    return (
      <Section title={t.title}>
        <EmptyState>{t.notMeasured}</EmptyState>
      </Section>
    );
  }
  const count = (stage: string) => funnel.stages.find((item) => item.stage === stage)?.count ?? 0;
  const started = count("started");
  const shareBefore = (stage: string) => previous?.stages.find((item) => item.stage === stage)?.share ?? null;
  const spomeni = funnel.stages.filter((item) => item.stage !== "opened");
  const top = Math.max(1, ...spomeni.map((item) => item.count));

  return (
    <Section title={t.title} description={t.description}>
      {funnel.from > from ? <p className="text-[15px]">{fill(t.since, { day: shortDay(funnel.from, true) })}</p> : null}
      <div className="flex items-baseline justify-between gap-3 border-b border-line pb-3">
        <span>{t.stages.opened}</span>
        <span className="font-bold tabular-nums">{formatCount(count("opened"))}</span>
      </div>
      {started === 0 ? (
        <EmptyState>{t.empty}</EmptyState>
      ) : (
        <>
          <ol className="flex flex-col gap-4">
            {spomeni.map((item) => {
              const before = shareBefore(item.stage);
              const loss = funnel.biggestLoss?.after === item.stage ? funnel.biggestLoss : null;
              const share = item.share === null ? null : percent(item.share);
              const opened = item.stage === "started";
              const details = [
                opened
                  ? share && fill(t.shareOfOpened, { percent: share })
                  : fill(share === null ? t.share : t.sharePercent, {
                      count: formatCount(item.count),
                      of: formatCount(item.of ?? 0),
                      percent: share ?? "",
                    }),
                before === null || share === null
                  ? null
                  : fill(opened ? t.shareOfOpenedBefore : t.shareBefore, { percent: percent(before) }),
                item.stage === "photo" ? fill(t.withPhoto, { count: formatCount(funnel.withPhoto) }) : null,
              ].filter(Boolean);
              return (
                <li key={item.stage} className="flex flex-col gap-1">
                  <div className="flex items-baseline justify-between gap-3">
                    <span>{t.stages[item.stage]}</span>
                    <span className="shrink-0 font-bold tabular-nums">{formatCount(item.count)}</span>
                  </div>
                  <div className="h-2.5 overflow-hidden rounded-full bg-line" aria-hidden="true">
                    <div className="h-full rounded-full bg-teal" style={{ width: `${(item.count / top) * 100}%` }} />
                  </div>
                  <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[14px] text-plum-soft">
                    {details.length > 0 ? <span>{details.join(" · ")}</span> : null}
                    {loss ? (
                      <Badge tone="warn">{fill(t.biggestLoss, { lost: formatCount(loss.lost), of: formatCount(loss.of) })}</Badge>
                    ) : null}
                  </span>
                </li>
              );
            })}
          </ol>
          {started < MIN_STARTED_FOR_LOSS ? (
            <p className="text-[15px]">{fill(t.tooFew, { count: formatCount(started) })}</p>
          ) : null}
        </>
      )}
      <p className="text-[14px] text-plum-soft">{t.openedNote}</p>

      {started === 0 ? null : (
        <div className="flex flex-col gap-2">
          <h3 className="text-lg font-extrabold">{t.entrancesTitle}</h3>
          <ul className="flex flex-col">
            {funnel.entrances.map((row) => (
              <li key={row.entrance} className="flex flex-col gap-0.5 border-t border-line py-2.5">
                <span className="font-bold">{t.entrances[row.entrance]}</span>
                {row.started === 0 ? (
                  <span className="text-[15px] text-plum-soft">{t.entranceEmpty}</span>
                ) : (
                  <>
                    <span className="text-[15px]">
                      {fill(row.started >= MIN_SHARE_BASE ? t.entranceDonePercent : t.entranceDone, {
                        done: formatCount(row.done),
                        started: formatCount(row.started),
                        percent: percent(row.done / row.started),
                      })}
                    </span>
                    <span className="text-[14px] text-plum-soft">
                      {fill(t.entranceSteps, {
                        started: formatCount(row.started),
                        photo: formatCount(row.photo),
                        review: formatCount(row.review),
                      })}
                    </span>
                  </>
                )}
              </li>
            ))}
          </ul>
          <p className="text-[14px] text-plum-soft">{t.entrancesNote}</p>
        </div>
      )}
    </Section>
  );
}
