import "server-only";
import { renderEmail, sendEmail, type EmailInput } from "@/server/email/send";
import { env } from "@/server/env";
import { createAdminClient } from "@/server/supabase/admin";

/**
 * Servisne poruke koje se šalju jednom: potvrda kupcu i dojave na info@tragsape.com. Zapis u
 * `service_notices` nastaje prije slanja, pa ga dva istodobna poziva ne mogu poslati dvaput. Ponavlja se
 * samo slanje koje je izričito neuspjelo, ograničen broj puta.
 */

export type NoticeOutcome = "sent" | "skipped" | "failed";

type NoticeLimits = {
  maxAttempts: number;
  /** Najmanji razmak između pokušaja; dnevni se posao nakon greške ponavlja svakih pola minute. */
  retryMinutes: number;
  /** Dojava o kvaru mora otići i kad ne radi sama baza; tada je čuva samo memorija procesa. */
  evenWithoutDatabase?: boolean;
};

const sentWithoutRecord = new Set<string>();

/** Šalje poruku ako pod tim ključem još nije poslana. Nikad ne baca grešku. */
export async function sendOnce(key: string, input: EmailInput, limits: NoticeLimits): Promise<NoticeOutcome> {
  if (sentWithoutRecord.has(key)) {
    // Otišla je dok baza nije radila; kad baza opet radi, zapisa nema, ali poruka je stigla.
    return "skipped";
  }
  try {
    const admin = createAdminClient();
    const { data: claimed, error } = await admin.rpc("claim_service_notice", {
      p_key: key,
      p_max_attempts: limits.maxAttempts,
      p_retry_minutes: limits.retryMinutes,
    });
    if (error) {
      if (!limits.evenWithoutDatabase) {
        throw new Error(error.message);
      }
      const sent = await sendEmail(input);
      if (sent) {
        sentWithoutRecord.add(key);
      }
      return sent ? "sent" : "failed";
    }
    if (claimed !== true) {
      return "skipped";
    }
    const delivered = await sendEmail(input);
    const now = new Date().toISOString();
    const { error: markError } = await admin
      .from("service_notices")
      .update(delivered ? { sent_at: now } : { failed_at: now })
      .eq("key", key);
    if (markError) {
      // Redak ostaje bez ishoda, pa se ne ponavlja: bolje jedna poruka manje nego dvije.
      console.error(`[dojave] ishod nije zapisan (${key})`, markError.message);
    }
    return delivered ? "sent" : "failed";
  } catch (error) {
    console.error(`[dojave] poruka nije poslana (${key})`, error);
    return "failed";
  }
}

export type OwnerAlert = {
  subject: string;
  heading: string;
  paragraphs: string[];
  button?: { label: string; path: string };
  footnote?: string;
};

/** Dojava vlasniku servisa na info@tragsape.com (ORDER_NOTIFY_EMAIL), jednom po ključu. */
export async function alertOwner(key: string, alert: OwnerAlert, limits: NoticeLimits): Promise<NoticeOutcome> {
  const { html, text } = renderEmail({
    heading: alert.heading,
    paragraphs: alert.paragraphs,
    button: alert.button ? { label: alert.button.label, url: `${env.siteUrl}${alert.button.path}` } : undefined,
    footnote: alert.footnote,
  });
  return sendOnce(key, { to: env.orderNotifyEmail, subject: alert.subject, html, text }, limits);
}
