import type { ReactNode } from "react";
import { DayReader } from "@/components/admin/statistics/day-reader";
import { EmptyState } from "@/components/admin/ui";
import { axisTop, type Day, type DaySeries } from "@/lib/statistics";
import { formatCount, shortDay, weekdayDay } from "@/lib/statistics-text";
import { fill } from "@/lib/text";
import { adminStatistics } from "@/messages/hr/admin-statistics";

const t = adminStatistics.daily;

/** Visina crteža u točkama; dovoljno i za dodir prstom. */
const HEIGHT = 88;
/** Zaobljeni vrh stupca; dno se siječe na osnovnoj crti. */
const RADIUS = 2;

/** Udio dana koji zauzima stupac: kad je dana malo, stupac ostaje uzak umjesto da ispuni cijeli dan. */
function barShare(days: number): number {
  return days <= 10 ? 0.4 : 0.7;
}

/**
 * Mali graf jedne mjere po danima, iscrtan na poslužitelju. Vodoravno je postotak širine, pa se rasteže bez
 * izobličenja; okomito svaki graf ima svoju mjeru. Dan prije početka mjerenja je siva površina, a ne nula;
 * današnji dan je blijeđi jer još traje. Napomena (`children`) stoji odmah ispod grafa na koji se odnosi.
 */
export function DayChart({ series, today, children }: { series: DaySeries; today: Day; children?: ReactNode }) {
  const { points, max, waves } = series;
  const label = adminStatistics.metrics[series.metric];
  const top = axisTop(max);
  const band = 100 / points.length;
  const share = barShare(points.length);
  const missing = points.filter((point) => point.value === null).length;
  if (missing === points.length) {
    return (
      <div className="flex min-w-0 flex-col gap-2">
        <h3 className="text-lg font-extrabold">{label}</h3>
        <EmptyState>{t.noData}</EmptyState>
      </div>
    );
  }
  const middle = points[Math.floor(points.length / 2)].day;
  const texts = points.map(({ day, value }) =>
    fill(t.dayValue, {
      day: day === today ? fill(t.todayPartial, { day: weekdayDay(day) }) : weekdayDay(day),
      value: value === null ? t.notMeasured : formatCount(value),
    }),
  );

  return (
    <div className="flex min-w-0 flex-col">
      <h3 className="text-lg font-extrabold">{label}</h3>
      <div className="grid grid-cols-[2.25rem_minmax(0,1fr)] gap-x-1.5">
        <span
          aria-hidden="true"
          className="col-start-1 flex flex-col justify-between self-end text-right text-[12px] leading-none tabular-nums text-plum-soft"
          style={{ height: HEIGHT }}
        >
          <span>{formatCount(top)}</span>
          <span>0</span>
        </span>
        <div className="col-start-2 row-start-1">
          <DayReader label={label} texts={texts} resting={fill(t.max, { value: formatCount(max) })}>
            <svg width="100%" height={HEIGHT} aria-hidden="true" className="block border-y border-line">
              {missing > 0 ? <rect x="0" y="0" width={`${missing * band}%`} height={HEIGHT} className="fill-line" /> : null}
              {points.map(({ day, value }, index) => {
                if (!value) {
                  return null;
                }
                const height = Math.max(2, (value / top) * (HEIGHT - 4));
                return (
                  <rect
                    key={day}
                    x={`${(index + (1 - share) / 2) * band}%`}
                    y={HEIGHT - height}
                    width={`${share * band}%`}
                    height={height + RADIUS}
                    rx={RADIUS}
                    className={day === today ? "fill-teal/40" : "fill-teal"}
                  />
                );
              })}
              {waves.map((day) => {
                const x = `${points.findIndex((point) => point.day === day) * band}%`;
                return <line key={day} x1={x} x2={x} y1="0" y2={HEIGHT} strokeWidth="1.5" strokeDasharray="6 4" className="stroke-plum-soft" />;
              })}
            </svg>
          </DayReader>
        </div>
        <span aria-hidden="true" className="col-start-2 flex justify-between pt-1 text-[12px] text-plum-soft">
          <span>{shortDay(points[0].day)}</span>
          {points.length > 10 ? <span>{shortDay(middle)}</span> : null}
          <span>{t.todayShort}</span>
        </span>
      </div>
      {children}
    </div>
  );
}

/** Objašnjenje oznaka, jednom za sve grafove; samo one koje se na njima stvarno vide. */
export function ChartLegend({ missing, waves }: { missing: boolean; waves: boolean }) {
  const item = "inline-flex items-center gap-1.5";
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-[14px] text-plum-soft">
      <li className={item}>
        <span aria-hidden="true" className="size-3 rounded-sm bg-teal" />
        {t.legend.day}
      </li>
      <li className={item}>
        <span aria-hidden="true" className="size-3 rounded-sm bg-teal/40" />
        {t.legend.today}
      </li>
      {missing ? (
        <li className={item}>
          <span aria-hidden="true" className="size-3 rounded-sm bg-line" />
          {t.legend.missing}
        </li>
      ) : null}
      {waves ? (
        <li className={item}>
          <span aria-hidden="true" className="h-3 border-l-2 border-dashed border-plum-soft" />
          {t.legend.wave}
        </li>
      ) : null}
    </ul>
  );
}
