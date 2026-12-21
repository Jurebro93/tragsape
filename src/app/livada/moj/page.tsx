import type { Metadata } from "next";
import { FindMine } from "@/components/livada/find-mine";
import { SiteFooter, SiteHeader } from "@/components/site-chrome";
import { meadow } from "@/messages/hr/meadow";

const t = meadow.mine;

export const metadata: Metadata = { title: t.metaTitle, robots: { index: false, follow: false } };

/** Ulaz s poveznice iz e-maila: prepozna cvijet po ključu iza znaka # i vodi na njega. Bez upita u adresi. */
export default function MineFlowerPage() {
  return (
    <>
      <SiteHeader tone="butter" />
      <main className="mx-auto flex w-full max-w-xl flex-1 flex-col items-start gap-5 px-5 pb-16 pt-10">
        <h1 className="text-4xl font-extrabold leading-tight">{t.title}</h1>
        <FindMine />
      </main>
      <SiteFooter />
    </>
  );
}
