import type { Route } from "next";
import Link from "next/link";
import { ArrowRightIcon } from "@/components/icons";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import type { Memorial } from "@/lib/memorial";
import { fill, plural } from "@/lib/text";
import { account } from "@/messages/hr/account";
import { owner } from "@/messages/hr/owner";
import type { WaitingPackage } from "@/server/owner/overview";

const t = owner.overview;

/** Uz karticu spomena: koliko poruka iz knjige sjećanja čeka, s poveznicom na mjesto gdje se odobravaju. */
export function PendingMessages({ memorialId, petName, count }: { memorialId: string; petName: string; count: number }) {
  if (count === 0) {
    return null;
  }
  return (
    <Link
      href={`/moji-ljubimci/${memorialId}#poruke` as Route}
      className="flex min-h-11 w-full items-center justify-between gap-3 rounded-2xl bg-butter px-4 py-2 font-bold text-plum no-underline hover:underline"
    >
      <span>
        <span className="sr-only">{petName}: </span>
        {plural(count, t.pendingMessages)}
      </span>
      <ArrowRightIcon size={18} className="shrink-0 text-teal" />
    </Link>
  );
}

/** Paket koji čeka na računu (preuzeti poklon ili uplata koja nije vezana uz spomen) i kako ga iskoristiti. */
export function WaitingPackages({ packages, memorials }: { packages: WaitingPackage[]; memorials: Memorial[] }) {
  if (packages.length === 0) {
    return null;
  }
  // Paket se primjenjuje na pregledu, i to samo na vlastiti besplatni spomen koji admin nije sakrio.
  const eligible = memorials.filter((memorial) => memorial.tier === "free" && memorial.status !== "hidden" && memorial.name !== "");
  return (
    <Card className="flex flex-col gap-4 bg-mint!">
      <div className="flex flex-col gap-1.5">
        <h2 className="text-2xl font-extrabold">{packages.length === 1 ? t.package.title : t.package.titleMany}</h2>
        {packages.length === 1 ? (
          <p>{fill(t.package.body, { tier: account.tier[packages[0].tier] })}</p>
        ) : (
          <>
            <p>{t.package.bodyMany}</p>
            <ul className="list-disc pl-5 font-bold">
              {packages.map((item) => (
                <li key={item.id}>{account.tier[item.tier]}</li>
              ))}
            </ul>
          </>
        )}
        <p>{eligible.length > 0 ? t.package.how : t.package.howNew}</p>
      </div>
      {eligible.length > 0 ? (
        <ul className="flex flex-col gap-2">
          {eligible.map((memorial) => (
            <li key={memorial.id}>
              <Link
                href={`/izradi/${memorial.id}/pregled` as Route}
                className="flex min-h-14 items-center justify-between gap-3 rounded-2xl bg-white px-4 py-3 text-plum no-underline hover:bg-butter"
              >
                <span className="flex min-w-0 flex-col gap-0.5">
                  <span className="font-bold [overflow-wrap:anywhere]">{fill(t.package.use, { name: memorial.name })}</span>
                  <span className="text-sm text-plum-soft">{account.status[memorial.status]}</span>
                </span>
                <ArrowRightIcon className="shrink-0 text-teal" />
              </Link>
            </li>
          ))}
        </ul>
      ) : null}
      <ButtonLink href="/izradi" variant={eligible.length > 0 ? "secondary" : "primary"}>
        {account.newMemorial}
      </ButtonLink>
    </Card>
  );
}
