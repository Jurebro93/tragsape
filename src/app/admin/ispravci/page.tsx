import type { Metadata } from "next";
import { Suspense } from "react";
import { Badge, EmptyState, FilterTabs, LoadingBlock, PageHeader, Section } from "@/components/admin/ui";
import { formatDateTime } from "@/lib/format";
import { fill } from "@/lib/text";
import { corrections } from "@/messages/hr/corrections";
import { CORRECTION_STATUSES, loadCorrections, parseCorrectionStatus } from "@/server/admin/corrections";
import { firstParam } from "@/server/admin/queries";
import { requireAdmin } from "@/server/auth";
import { setCorrectionStatusAction } from "./actions";

const t = corrections.admin;

export const metadata: Metadata = { title: t.title };

async function List({ searchParams }: Pick<PageProps<"/admin/ispravci">, "searchParams">) {
  await requireAdmin("/admin/ispravci");
  const status = parseCorrectionStatus(firstParam((await searchParams).stanje));
  const rows = await loadCorrections(status);
  return (
    <>
      <FilterTabs
        items={CORRECTION_STATUSES.map((item) => ({ href: `/admin/ispravci?stanje=${item}`, label: t.filters[item], current: item === status }))}
      />
      <Section title={t.filters[status]}>
        {rows.length === 0 ? (
          <EmptyState>{t.empty}</EmptyState>
        ) : (
          <ul className="flex flex-col gap-3">
            {rows.map((row) => (
              <li key={row.id} className="flex flex-col gap-2 rounded-2xl border border-line bg-white p-4">
                <span className="flex flex-wrap items-center gap-2 text-sm text-plum-soft">
                  <Badge tone={row.status === "fixed" ? "good" : row.status === "rejected" ? "neutral" : "warn"}>{t.statuses[row.status]}</Badge>
                  {formatDateTime(row.createdAt)} · {row.email ?? t.noEmail}
                  {row.coupon ? ` · ${fill(t.code, { code: row.coupon.code })} (${row.coupon.used ? t.codeUsed : t.codeUnused})` : ""}
                </span>
                {row.subject ? (
                  <p className="text-[15px]">
                    <span className="font-bold">{t.subject}:</span> {row.subject}
                  </p>
                ) : null}
                <p className="text-[15px] [overflow-wrap:anywhere]">
                  <span className="font-bold">{t.page}:</span>{" "}
                  <a href={row.page} target="_blank" rel="noopener noreferrer" className="font-bold text-teal">
                    {row.page}
                  </a>
                </p>
                <p className="whitespace-pre-line text-[16px] leading-relaxed [overflow-wrap:anywhere]">{row.message}</p>
                <div className="flex flex-wrap gap-4">
                  {(row.status === "new" ? (["fixed", "rejected"] as const) : (["new"] as const)).map((next) => (
                    <form key={next} action={setCorrectionStatusAction}>
                      <input type="hidden" name="id" value={row.id} />
                      <input type="hidden" name="status" value={next} />
                      <button type="submit" className="min-h-11 cursor-pointer font-bold text-teal underline">
                        {next === "fixed" ? t.markFixed : next === "rejected" ? t.reject : t.reopen}
                      </button>
                    </form>
                  ))}
                </div>
              </li>
            ))}
          </ul>
        )}
      </Section>
    </>
  );
}

export default function AdminCorrectionsPage(props: PageProps<"/admin/ispravci">) {
  return (
    <>
      <PageHeader title={t.title} intro={t.intro} />
      <Suspense fallback={<LoadingBlock className="h-40" />}>
        <List searchParams={props.searchParams} />
      </Suspense>
    </>
  );
}
