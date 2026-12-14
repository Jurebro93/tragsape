import "server-only";
import { cookies } from "next/headers";
import { CLAIM_COOKIE } from "@/lib/claim";
import { emailSchema } from "@/lib/validation";
import { auth as messages } from "@/messages/hr/auth";
import type { Viewer } from "@/server/auth";
import { env } from "@/server/env";
import { actionIpHash, emailRateKey, withinRateLimit } from "@/server/public/visitor";
import { createSessionClient } from "@/server/supabase/session";

/**
 * E-mail uz objavu ili plaćanje (odluka vlasnika 14. 12. 2026.): anonimni vlasnik nacrta upiše
 * adresu, Supabase je spremi kao promjenu koja čeka potvrdu i pošalje e-mail s kodom i poveznicom,
 * a objava ili plaćanje idu odmah. Dok adresa nije potvrđena, na nju ne idu ni poruke ni podsjetnici.
 */
export type PublishEmail =
  /** Adresa za narudžbu: prijavljenog korisnika ili upisana (čeka potvrdu). */
  | { ok: true; email: string | null; pending: boolean }
  | { ok: false; error: string }
  /** Adresa već ima račun: poslan je kod za prijavu, a nacrt se nakon prijave prenosi na taj račun. */
  | { ok: false; existing: string };

export async function attachPublishEmail(viewer: Viewer | null, raw: unknown, returnPath: string): Promise<PublishEmail> {
  if (viewer && !viewer.isAnonymous) {
    return { ok: true, email: viewer.email, pending: false };
  }
  if (!viewer) {
    return { ok: false, error: messages.errors.generic };
  }
  const parsed = emailSchema.safeParse(String(raw ?? "").trim().toLowerCase());
  if (!parsed.success) {
    return { ok: false, error: messages.errors.email };
  }
  const email = parsed.data;
  const ipHash = await actionIpHash();
  if (!(await withinRateLimit(`kod-ip:${ipHash}`, 3600, 10)) || !(await withinRateLimit(`kod-email:${emailRateKey(email)}`, 3600, 5))) {
    return { ok: false, error: messages.errors.rate };
  }
  const supabase = await createSessionClient();
  const { error } = await supabase.auth.updateUser({ email }, { emailRedirectTo: `${env.siteUrl}/moji-ljubimci` });
  if (!error) {
    return { ok: true, email, pending: true };
  }
  if (error.code === "email_exists") {
    // Nacrt se prenosi na postojeći račun nakon prijave, uz jednokratan token koji imaju samo ovaj
    // preglednik (kolačić) i primatelj e-maila (poveznica).
    const { data: token } = await supabase.rpc("create_draft_claim");
    let redirectTo = `${env.siteUrl}${returnPath}`;
    if (typeof token === "string" && token !== "") {
      (await cookies()).set(CLAIM_COOKIE, token, {
        httpOnly: true,
        sameSite: "lax",
        secure: process.env.NODE_ENV === "production",
        maxAge: 60 * 60,
        path: "/",
      });
      redirectTo += `${redirectTo.includes("?") ? "&" : "?"}preuzmi=${token}`;
    }
    const { error: otpError } = await supabase.auth.signInWithOtp({
      email,
      options: { shouldCreateUser: false, emailRedirectTo: redirectTo },
    });
    return otpError ? { ok: false, error: messages.errors.generic } : { ok: false, existing: email };
  }
  if (error.code === "over_email_send_rate_limit" || error.status === 429) {
    // Ponovljeni klik s istom adresom: potvrda je već poslana, pa se smije nastaviti.
    const { data } = await supabase.auth.getUser();
    if (data.user?.new_email?.toLowerCase() === email) {
      return { ok: true, email, pending: true };
    }
    return { ok: false, error: messages.errors.rate };
  }
  return { ok: false, error: error.code === "email_address_invalid" ? messages.errors.email : messages.errors.generic };
}
