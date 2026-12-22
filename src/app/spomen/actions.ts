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

/** Razmak između dviju potvrda istom računu; unutar njega Supabase na novo slanje odgovara „pričekaj". */
const RESEND_GAP_MS = 60_000;

/**
 * „Pošalji potvrdu ponovno" u vlasnikovoj traci. Adresa se čita iz računa, ne iz obrasca.
 *
 * Dok je zadnja potvrda mlađa od minute, slanje se i ne pokušava: Supabase bi ga odbio, a pokušaj
 * bi se uzalud oduzeo od satnog ograničenja, pa bi nestrpljiv dodir na gumb zaključao vlasnika.
 */
export async function resendConfirmationAction(_previous: ResendState, _formData: FormData): Promise<ResendState> {
  void _previous;
  void _formData;
  const supabase = await createSessionClient();
  const { data } = await supabase.auth.getUser();
  const sentAt = Date.parse(data.user?.email_change_sent_at ?? "");
  if (data.user?.new_email && Number.isFinite(sentAt) && Date.now() - sentAt < RESEND_GAP_MS) {
    return { status: "wait" };
  }
  return resendConfirmation();
}
