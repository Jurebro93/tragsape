import { CorrectionReport } from "@/components/corrections/correction-report";
import { CONTACT_EMAIL as CONTACT } from "@/lib/contact";
import { formatPetDate } from "@/lib/format";
import { fill } from "@/lib/text";
import { directory as t } from "@/messages/hr/directory";
import { CORRECTION_DISCOUNT_PCT } from "@/server/corrections";

/** Odakle su podaci i kako prijaviti ispravak. */
export function SourceNote({
  url,
  version,
  fetchedOn,
  subject,
}: {
  url: string;
  version: string;
  fetchedOn: string;
  /** Na što se prijava netočnog podatka odnosi, npr. naziv ustanove. */
  subject?: string;
}) {
  return (
    <section aria-labelledby="izvor-podataka" className="flex flex-col gap-2 rounded-3xl bg-mint px-5 py-4 text-[15px] leading-relaxed">
      <h2 id="izvor-podataka" className="font-display text-lg font-extrabold">
        {t.source.title}
      </h2>
      <p>
        {fill(t.source.text, { version: formatPetDate(version) ?? version, fetched: formatPetDate(fetchedOn) ?? fetchedOn })}{" "}
        <a href={url} target="_blank" rel="noopener noreferrer" className="font-semibold text-teal-deep underline underline-offset-4">
          {t.source.link}
        </a>
      </p>
      <p>
        {t.source.fix}{" "}
        <a href={`mailto:${CONTACT}`} className="font-semibold text-teal-deep underline underline-offset-4">
          {CONTACT}
        </a>
      </p>
      <CorrectionReport percent={CORRECTION_DISCOUNT_PCT} subject={subject} />
    </section>
  );
}
