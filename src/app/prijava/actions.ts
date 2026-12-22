"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { CLAIM_COOKIE } from "@/lib/claim";
import { checkNewPassword, passwordErrorKey } from "@/lib/password";
import { emailSchema } from "@/lib/validation";
import { auth as messages } from "@/messages/hr/auth";
import { getViewer, safeNextPath } from "@/server/auth";
import { env } from "@/server/env";
import { actionIpHash, emailRateKey, withinRateLimit } from "@/server/public/visitor";
import { createSessionClient } from "@/server/supabase/session";


export type EmailCodeState = {
  step: "email" | "code";
  email: string;
  /** Vrsta potvrde: obična prijava ili dodjela e-maila anonimnom nacrtu. */
  mode: "email" | "email_change";
  error: string | null;
};

function friendlyAuthError(error: { code?: string; status?: number; message?: string }): string {
  if (error.code === "over_email_send_rate_limit" || error.status === 429) {
    return messages.errors.rate;
  }
  if (error.code === "validation_failed" || error.code === "email_address_invalid") {
    return messages.errors.email;
  }
  return messages.errors.generic;
}

/** Šalje kod na e-mail. Odgovor je isti postoji li račun ili ne. */
export async function requestCodeAction(_previous: EmailCodeState, formData: FormData): Promise<EmailCodeState> {
  const parsed = emailSchema.safeParse(String(formData.get("email") ?? "").trim().toLowerCase());
  if (!parsed.success) {
    return { step: "email", email: String(formData.get("email") ?? ""), mode: "email", error: messages.errors.email };
  }
  const email = parsed.data;
  // Vlastito ograničenje po posjetitelju i adresi: Supabase sve zahtjeve vidi s adrese poslužitelja,
  // pa bi jedan napadač inače potrošio kvotu e-mailova za sve, i zatrpao tuđi sandučić kodovima.
  const ipHash = await actionIpHash();
  if (!(await withinRateLimit(`kod-ip:${ipHash}`, 3600, 10)) || !(await withinRateLimit(`kod-email:${emailRateKey(email)}`, 3600, 5))) {
    return { step: "email", email, mode: "email", error: messages.errors.rate };
  }
  const next = safeNextPath(String(formData.get("next") ?? ""));
  const redirectTo = `${env.siteUrl}${next}`;
  const supabase = await createSessionClient();
  const viewer = await getViewer();

  if (viewer?.isAnonymous) {
    // Nacrt već postoji pod anonimnim korisnikom: e-mail se dodjeljuje tom istom korisniku.
    const { error } = await supabase.auth.updateUser({ email }, { emailRedirectTo: redirectTo });
    if (!error) {
      return { step: "code", email, mode: "email_change", error: null };
    }
    if (error.code !== "email_exists") {
      return { step: "email", email, mode: "email", error: friendlyAuthError(error) };
    }
    // E-mail već ima račun. Nacrt se prenosi na njega nakon prijave, uz jednokratan token
    // koji imaju samo ovaj preglednik (kolačić) i primatelj e-maila (poveznica).
    const { data: token } = await supabase.rpc("create_draft_claim");
    let claimRedirect = redirectTo;
    if (typeof token === "string" && token !== "") {
      (await cookies()).set(CLAIM_COOKIE, token, {
        httpOnly: true,
        sameSite: "lax",
        secure: process.env.NODE_ENV === "production",
        maxAge: 60 * 60,
        path: "/",
      });
      claimRedirect += `${redirectTo.includes("?") ? "&" : "?"}preuzmi=${token}`;
    }
    const { error: otpError } = await supabase.auth.signInWithOtp({
      email,
      options: { shouldCreateUser: false, emailRedirectTo: claimRedirect },
    });
    if (otpError) {
      return { step: "email", email, mode: "email", error: friendlyAuthError(otpError) };
    }
    return { step: "code", email, mode: "email", error: null };
  }

  const { error } = await supabase.auth.signInWithOtp({
    email,
    options: { shouldCreateUser: true, emailRedirectTo: redirectTo },
  });
  if (error) {
    return { step: "email", email, mode: "email", error: friendlyAuthError(error) };
  }
  return { step: "code", email, mode: "email", error: null };
}

/** Lijevak: adresa upisana uz objavu je potvrđena; korak se bilježi za vlasnikove spomene. */
async function trackEmailConfirmed(): Promise<void> {
  const viewer = await getViewer();
  if (!viewer || viewer.isAnonymous) return;
  const supabase = await createSessionClient();
  // Javni tuđi spomeni su također čitljivi, pa se izričito traže samo vlastiti.
  const { data } = await supabase.from("memorials").select("id").eq("owner_id", viewer.id).neq("status", "draft").limit(20);
  for (const row of data ?? []) {
    await supabase.rpc("track_funnel", { p_name: "email_confirmed", p_memorial_id: row.id });
  }
}

/** Prenosi nacrte anonimnog korisnika ako postoji token; tiho preskače ako ga nema. */
async function claimDrafts(token: string | null | undefined) {
  const cookieStore = await cookies();
  const claim = token ?? cookieStore.get(CLAIM_COOKIE)?.value;
  if (!claim) {
    return;
  }
  const supabase = await createSessionClient();
  await supabase.rpc("claim_drafts", { p_token: claim });
  cookieStore.delete(CLAIM_COOKIE);
}

/**
 * Token za prijenos nacrta, zatražen dok anonimna sesija još postoji; prijava lozinkom je zamijeni.
 * Null kad nema što prenijeti ili kad token već čeka u kolačiću (`claimDrafts` ga tada sam pročita):
 * novi bi poništio onaj koji je možda već u poslanom e-mailu.
 */
async function draftClaimToken(): Promise<string | null> {
  const viewer = await getViewer();
  if (!viewer?.isAnonymous || (await cookies()).get(CLAIM_COOKIE)) {
    return null;
  }
  const supabase = await createSessionClient();
  const { data } = await supabase.rpc("create_draft_claim");
  return typeof data === "string" && data !== "" ? data : null;
}

export async function verifyCodeAction(_previous: EmailCodeState, formData: FormData): Promise<EmailCodeState> {
  const email = String(formData.get("email") ?? "");
  const mode = formData.get("mode") === "email_change" ? "email_change" : "email";
  const code = String(formData.get("code") ?? "").replace(/\D/g, "");
  const next = safeNextPath(String(formData.get("next") ?? ""));
  if (code.length !== 6) {
    return { step: "code", email, mode, error: messages.errors.code };
  }
  // Pogađanje koda: najviše 10 pokušaja u 15 minuta po adresi i 20 po posjetitelju.
  const ipHash = await actionIpHash();
  if (!(await withinRateLimit(`provjera-ip:${ipHash}`, 900, 20)) || !(await withinRateLimit(`provjera-email:${emailRateKey(email)}`, 900, 10))) {
    return { step: "code", email, mode, error: messages.password.rate };
  }
  const supabase = await createSessionClient();
  const { error } = await supabase.auth.verifyOtp({ email, token: code, type: mode });
  if (error) {
    return { step: "code", email, mode, error: messages.errors.code };
  }
  if (mode === "email_change") {
    await trackEmailConfirmed();
  }
  await claimDrafts(null);
  redirect(next);
}

/** Potvrda poveznicom iz e-maila. Traži klik na gumb, pa je skeneri pošte ne mogu potrošiti. */
export async function confirmLinkAction(formData: FormData): Promise<void> {
  const tokenHash = String(formData.get("token_hash") ?? "");
  const rawType = formData.get("type");
  const type = rawType === "email_change" ? "email_change" : rawType === "recovery" ? "recovery" : "email";
  const next = safeNextPath(String(formData.get("next") ?? ""));
  const claim = String(formData.get("claim") ?? "") || null;
  const supabase = await createSessionClient();
  const { error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type });
  if (error) {
    redirect("/prijava?greska=poveznica");
  }
  if (type === "email_change") {
    await trackEmailConfirmed();
  }
  await claimDrafts(claim);
  redirect(next);
}

/** Odjava pa natrag na prijavu, za prijavu drugim računom u istom pregledniku. */
export async function switchAccountAction(formData: FormData): Promise<void> {
  const next = safeNextPath(String(formData.get("next") ?? ""));
  const supabase = await createSessionClient();
  await supabase.auth.signOut();
  redirect(`/prijava?dalje=${encodeURIComponent(next)}`);
}

export async function signOutAction(): Promise<void> {
  const supabase = await createSessionClient();
  await supabase.auth.signOut();
  redirect("/");
}

export type PasswordState = { email: string; error: string | null };

/** Kamo nakon prijave lozinkom kad adresa nije zadana: admin u admin, ostali na svoje ljubimce. */
async function homeAfterSignIn(requested: string): Promise<string> {
  if (requested !== "") {
    return safeNextPath(requested);
  }
  const supabase = await createSessionClient();
  const { data } = await supabase.rpc("is_admin");
  return data === true ? "/admin" : "/moji-ljubimci";
}

/**
 * Prijava lozinkom (odluka vlasnika 14. 12. 2026.): uz kod iz e-maila, svatko tko je u računu
 * postavio lozinku može se prijaviti i njome.
 */
export async function passwordSignInAction(_previous: PasswordState, formData: FormData): Promise<PasswordState> {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");
  const requested = String(formData.get("next") ?? "");
  if (!emailSchema.safeParse(email).success || password.length === 0 || password.length > 200) {
    return { email, error: messages.password.error };
  }
  // Pogađanje lozinke: najviše 10 pokušaja u 15 minuta po posjetitelju i 10 na sat po adresi.
  const ipHash = await actionIpHash();
  if (!(await withinRateLimit(`lozinka-ip:${ipHash}`, 900, 10)) || !(await withinRateLimit(`lozinka-email:${emailRateKey(email)}`, 3600, 10))) {
    return { email, error: messages.password.rate };
  }
  const claim = await draftClaimToken();
  const supabase = await createSessionClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) {
    return { email, error: error.status === 429 ? messages.password.rate : messages.password.error };
  }
  await claimDrafts(claim);
  redirect(await homeAfterSignIn(requested));
}

export type ResetState = { step: "email" | "code"; email: string; error: string | null };

/** Zaboravljena lozinka, prvi korak: kod na e-mail. Odgovor je isti postoji li račun ili ne. */
export async function requestPasswordResetAction(_previous: ResetState, formData: FormData): Promise<ResetState> {
  const parsed = emailSchema.safeParse(String(formData.get("email") ?? "").trim().toLowerCase());
  if (!parsed.success) {
    return { step: "email", email: String(formData.get("email") ?? ""), error: messages.errors.email };
  }
  const email = parsed.data;
  const ipHash = await actionIpHash();
  if (!(await withinRateLimit(`reset-ip:${ipHash}`, 3600, 5)) || !(await withinRateLimit(`reset-email:${emailRateKey(email)}`, 3600, 3))) {
    return { step: "email", email, error: messages.password.rate };
  }
  const supabase = await createSessionClient();
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${env.siteUrl}/moji-ljubimci/racun#lozinka`,
  });
  if (error && error.status === 429) {
    return { step: "email", email, error: messages.password.rate };
  }
  return { step: "code", email, error: null };
}

/** Zaboravljena lozinka, drugi korak: kod iz e-maila i nova lozinka; nakon toga je korisnik prijavljen. */
export async function completePasswordResetAction(_previous: ResetState, formData: FormData): Promise<ResetState> {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const code = String(formData.get("code") ?? "").replace(/\D/g, "");
  const password = String(formData.get("password") ?? "");
  const problem = checkNewPassword(password, String(formData.get("repeat") ?? ""));
  if (problem) {
    return { step: "code", email, error: messages.passwordErrors[problem] };
  }
  if (code.length !== 6 || !emailSchema.safeParse(email).success) {
    return { step: "code", email, error: messages.reset.errors.code };
  }
  const ipHash = await actionIpHash();
  if (!(await withinRateLimit(`provjera-ip:${ipHash}`, 900, 20)) || !(await withinRateLimit(`provjera-email:${emailRateKey(email)}`, 900, 10))) {
    return { step: "code", email, error: messages.password.rate };
  }
  const claim = await draftClaimToken();
  const supabase = await createSessionClient();
  const { error } = await supabase.auth.verifyOtp({ email, token: code, type: "recovery" });
  if (error) {
    return { step: "code", email, error: messages.reset.errors.code };
  }
  // Prije nove lozinke: kod je potrošen i korisnik je prijavljen i ako lozinka ne prođe.
  await claimDrafts(claim);
  const { error: updateError } = await supabase.auth.updateUser({ password });
  if (updateError) {
    return { step: "code", email, error: messages.passwordErrors[passwordErrorKey(updateError)] };
  }
  redirect(await homeAfterSignIn(String(formData.get("next") ?? "")));
}
