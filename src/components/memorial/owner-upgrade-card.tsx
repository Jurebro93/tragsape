import type { Route } from "next";
import { hideUpgradeCardAction } from "@/app/spomen/actions";
import { LockIcon } from "@/components/icons";
import { ButtonLink } from "@/components/ui/button";
import { formatEuro } from "@/lib/format";
import type { Memorial } from "@/lib/memorial";
import { fill } from "@/lib/text";
import { common } from "@/messages/hr/common";
import { memorial as messages } from "@/messages/hr/memorial";
import { getOwnerUpgradeCard, savedItemsText } from "@/server/owner/upgrade-card";

const t = messages.ownerCard;

/**
 * Kartica ispod posvete koju vidi samo vlasnik besplatnog spomena: činjenično kaže što je
 * spremljeno, a posjetitelji ne vide. Čita sesiju, pa stoji unutar <Suspense> i ne ulazi u
 * predmemoriranu stranicu; za sve druge ne ispisuje ništa.
 */
export async function OwnerUpgradeCard({ memorial, photoCount }: { memorial: Memorial; photoCount: number }) {
  const card = await getOwnerUpgradeCard(memorial, photoCount);
  if (!card) {
    return null;
  }
  return (
    <aside className="flex flex-col gap-3 rounded-3xl border-2 border-line bg-white p-5" data-owner-card>
      <p className="flex items-center gap-2 text-sm font-bold text-plum-soft">
        <LockIcon aria-hidden="true" />
        {t.label}
      </p>
      <p className="font-medium [overflow-wrap:anywhere]">
        {fill(t.saved, { items: savedItemsText(card.saved) })} {t.visible}
      </p>
      <div className="flex flex-col">
        <p className="font-bold">{fill(t.price, { amount: formatEuro(card.unitAmountCents) })}</p>
        <p className="text-sm text-plum-soft">{fill(common.price.base, { amount: formatEuro(card.baseAmountCents) })}</p>
      </div>
      <ButtonLink href={`/izradi/${memorial.id}/pregled` as Route} variant="secondary" size="md">
        {t.action}
      </ButtonLink>
      <form action={hideUpgradeCardAction.bind(null, memorial.id)} className="flex justify-center">
        <button type="submit" className="min-h-11 px-3 text-[15px] font-semibold text-plum-soft underline underline-offset-4">
          {t.hide}
        </button>
      </form>
    </aside>
  );
}
