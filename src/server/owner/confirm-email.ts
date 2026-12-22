import "server-only";
import { getViewer } from "@/server/auth";
import { env } from "@/server/env";
import { actionIpHash, emailRateKey, releaseRateLimit, withinRateLimit } from "@/server/public/visitor";
import { createSessionClient } from "@/server/supabase/session";

/**
 * Ponovno slanje potvrde adrese vlasniku koji je objavio uz upisanu, još nepotvrđenu adresu.
 * Adresa se čita iz računa (promjena koja čeka potvrdu), nikad iz zahtjeva. Ograničeno po
 * korisniku, adresi i posjetitelju, jer Supabase sve zahtjeve vidi s adrese poslužitelja.
 */
export type ResendResult =
  | { status: "sent"; email: string }
  | { status: "wait" | "rate" | "existing" | "failed" };

export const RESEND_PER_HOUR = 3;
const RESEND_WINDOW_SECONDS = 3600;

export async function resendConfirmation(): Promise<ResendResult> {
  const viewer = await getViewer();
  if (!viewer || !viewer.isAnonymous) {
    return { status: "failed" };
  }
  const supabase = await createSessionClient();
  const { data } = await supabase.auth.getUser();
  const email = data.user?.new_email?.trim().toLowerCase();
  if (!email) {
    return { status: "failed" };
  }
  const limits: [key: string, max: number][] = [
    [`potvrda-ponovno:${viewer.id}`, RESEND_PER_HOUR],
    [`potvrda-ponovno-email:${emailRateKey(email)}`, RESEND_PER_HOUR],
    [`potvrda-ponovno-ip:${await actionIpHash()}`, 10],
  ];
  for (const [key, max] of limits) {
    if (!(await withinRateLimit(key, RESEND_WINDOW_SECONDS, max))) {
      return { status: "rate" };
    }
  }
  // Ista adresa kao ona koja čeka: Supabase izda novi kod i pošalje e-mail ponovno.
  const { error } = await supabase.auth.updateUser({ email }, { emailRedirectTo: `${env.siteUrl}/moji-ljubimci` });
  if (!error) {
    return { status: "sent", email };
  }
  if (error.code === "email_exists") {
    return { status: "existing" };
  }
  if (error.code === "over_email_send_rate_limit" || error.status === 429) {
    // Supabase nije poslao ništa (najmanji razmak ili satna kvota e-mailova projekta). Pokušaj se
    // vraća, inače bi tri takva dodira zaključala vlasnika na sat bez ijedne poslane potvrde.
    await Promise.all(limits.map(([key]) => releaseRateLimit(key, RESEND_WINDOW_SECONDS)));
    return { status: "wait" };
  }
  return { status: "failed" };
}
