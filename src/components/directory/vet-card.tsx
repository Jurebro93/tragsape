import type { Route } from "next";
import Link from "next/link";
import { ArrowRightIcon } from "@/components/icons";
import { mapsUrl, phoneNumbers, type VetEntry } from "@/lib/directory";
import { directory as t } from "@/messages/hr/directory";

const external = "font-semibold text-teal underline underline-offset-4 [overflow-wrap:anywhere] hover:text-teal-deep";

/** Jedna ustanova u popisu: naziv vodi na njezinu stranicu, ostalo su izravne radnje (poziv, karta, web). */
export function VetCard({ entry }: { entry: VetEntry }) {
  const phones = phoneNumbers(entry.phone);
  return (
    <li className="flex flex-col gap-2 rounded-3xl bg-white p-4">
      <div className="flex flex-col gap-1">
        <span className="text-[13px] font-bold uppercase tracking-[0.06em] text-terracotta-deep">
          {entry.farm ? t.farmKind : t.kinds[entry.kind]}
          {entry.practiceType ? ` · ${entry.practiceType}` : ""}
        </span>
        <Link
          href={`/imenik/veterinar/${entry.id}` as Route}
          className="font-display text-lg font-extrabold leading-snug text-plum no-underline hover:underline"
        >
          {entry.name}
        </Link>
      </div>
      <p className="text-[15px] leading-relaxed text-plum-soft">
        {[entry.street, `${entry.postalCode} ${entry.city}`.trim()].filter(Boolean).join(", ")}
      </p>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[15px]">
        {phones.slice(0, 2).map((phone) =>
          phone.tel ? (
            <a key={phone.label} href={`tel:${phone.tel}`} className={`${external} inline-flex min-h-11 items-center`}>
              {phone.label}
            </a>
          ) : (
            <span key={phone.label} className="inline-flex min-h-11 items-center">
              {phone.label}
            </span>
          ),
        )}
        <a href={mapsUrl(entry)} target="_blank" rel="noopener noreferrer" className={`${external} inline-flex min-h-11 items-center`}>
          {t.entry.map}
        </a>
        <Link
          href={`/imenik/veterinar/${entry.id}` as Route}
          className="inline-flex min-h-11 items-center gap-1 font-bold text-plum no-underline hover:underline"
        >
          {t.entry.details}
          <ArrowRightIcon size={16} className="text-terracotta" />
        </Link>
      </div>
    </li>
  );
}
