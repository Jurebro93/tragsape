import Link from "next/link";
import { ArrowRightIcon } from "@/components/icons";
import { cn } from "@/lib/cn";
import { fill } from "@/lib/text";
import { directory } from "@/messages/hr/directory";
import { listCremation, listVets } from "@/server/directory";

const t = directory.tiles;

/** Ulaz u imenik: veterinari i krematoriji. Na naslovnici i u Vodiču. */
export function DirectoryTiles({ withLead = false, className }: { withLead?: boolean; className?: string }) {
  const tiles = [
    { href: "/imenik/veterinari", title: t.vets, lead: fill(t.vetsLead, { count: listVets().length }), tone: "bg-mint text-teal-deep" },
    { href: "/imenik/krematoriji", title: t.cremation, lead: fill(t.cremationLead, { count: listCremation().length }), tone: "bg-butter text-plum" },
  ] as const;
  return (
    <section aria-labelledby="imenik-ulaz" className={cn("flex flex-col gap-3", className)}>
      <h2 id="imenik-ulaz" className="font-display text-2xl font-extrabold sm:text-3xl">
        {t.title}
      </h2>
      {withLead ? <p className="max-w-2xl leading-relaxed text-plum-soft">{t.lead}</p> : null}
      <ul className="grid gap-3 sm:grid-cols-2">
        {tiles.map((tile) => (
          <li key={tile.href}>
            <Link href={tile.href} className={cn("flex min-h-16 items-center justify-between gap-3 rounded-3xl px-5 py-4 no-underline hover:ring-2 hover:ring-teal", tile.tone)}>
              <span className="flex flex-col">
                <span className="font-display text-xl font-extrabold">{tile.title}</span>
                <span className="text-[14px] font-semibold">{tile.lead}</span>
              </span>
              <ArrowRightIcon size={22} />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
