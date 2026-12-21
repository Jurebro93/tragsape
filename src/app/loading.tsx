import { PawTrail } from "@/components/icons";
import { common } from "@/messages/hr/common";

/**
 * Stanje učitavanja dok stranica stiže. Većina stranica šalje svoj gotov okvir odmah, pa se ovo vidi
 * samo kad cijela stranica čeka na podatke. Bez teksta koji treperi: tihi trag šapa i oznaka za čitače zaslona.
 */
export default function Loading() {
  return (
    <main role="status" aria-label={common.loading} className="mx-auto flex w-full max-w-xl flex-1 flex-col items-center justify-center px-5 py-24">
      <PawTrail className="h-auto w-40 animate-pulse text-sun motion-reduce:animate-none" />
    </main>
  );
}
