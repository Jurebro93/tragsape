"use server";

import { refresh } from "next/cache";
import { resendConfirmation, type ResendResult } from "@/server/owner/confirm-email";
import { createSessionClient } from "@/server/supabase/session";

/** Vlasnik trajno skriva karticu o Memorijalu na svom spomenu. Tko smije, odlučuje baza. */
export async function hideUpgradeCardAction(memorialId: string): Promise<void> {
  if (!/^[0-9a-f-]{36}$/i.test(memorialId)) {
    return;
  }
  const supabase = await createSessionClient();
  const { error } = await supabase.rpc("hide_upgrade_card", { p_memorial_id: memorialId });
  if (error) {
    return;
  }
  // Kartica čita sesiju unutar <Suspense>; bez osvježenja ostala bi na zaslonu do ručnog učitavanja.
  refresh();
}

export type ResendState = ResendResult | null;

/** „Pošalji potvrdu ponovno" u vlasnikovoj traci. Adresa se čita iz računa, ne iz obrasca. */
export async function resendConfirmationAction(_previous: ResendState, _formData: FormData): Promise<ResendState> {
  void _previous;
  void _formData;
  return resendConfirmation();
}
