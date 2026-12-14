import "server-only";
import { suggestPromoCode } from "@/lib/promo-code";
import { EMAIL_COUPON_DAYS, EMAIL_COUPON_PCT } from "@/server/coupons";
import { fill } from "@/lib/text";
import { corrections as t } from "@/messages/hr/corrections";
import { renderEmail, sendEmail } from "@/server/email/send";
import { env } from "@/server/env";
import { subscribe } from "@/server/newsletter";
import { createAdminClient } from "@/server/supabase/admin";

/**
 * Prijava netočnog podatka i zahvala kodom za popust (odluka vlasnika 14. 12. 2026.).
 * Javne uloge nemaju pravo na tablicu, pa upis i izdavanje koda idu servisnim ključem.
 */

/** Popust za prijavu, u postocima. Kod je jednokratan; ista adresa dobiva isti kod dok ga ne iskoristi. */
export const CORRECTION_DISCOUNT_PCT = EMAIL_COUPON_PCT;
/** Koliko dugo kod vrijedi od izdavanja. */
export const CORRECTION_COUPON_DAYS = EMAIL_COUPON_DAYS;

export async function createCorrectionReport(input: {
  page: string;
  subject: string | null;
  message: string;
  ipHash: string;
}): Promise<{ token: string }> {
  const { data, error } = await createAdminClient()
    .from("correction_reports")
    .insert({ page: input.page, subject: input.subject, message: input.message, ip_hash: input.ipHash })
    .select("claim_token")
    .single();
  if (error) {
    throw new Error(`Prijava netočnosti nije spremljena: ${error.message}`);
  }
  return { token: data.claim_token };
}

export type CouponResult = { status: "sent" } | { status: "expired" };

/** Izda (ili ponovno pošalje) kod za prijavu i pošalje ga e-mailom. */
export async function claimCorrectionCoupon(input: { token: string; email: string; newsletter: boolean }): Promise<CouponResult> {
  const admin = createAdminClient();
  const validTo = new Date(Date.now() + CORRECTION_COUPON_DAYS * 24 * 60 * 60 * 1000).toISOString();
  let claimed: { code: string; valid_to: string | null } | null = null;
  // Novi kod može se slučajno poklopiti s postojećim; tada se pokuša s drugim.
  for (let attempt = 0; attempt < 3 && !claimed; attempt += 1) {
    const { data, error } = await admin.rpc("claim_correction_coupon", {
      p_token: input.token,
      p_email: input.email,
      p_code: suggestPromoCode(),
      p_percent: CORRECTION_DISCOUNT_PCT,
      p_valid_to: validTo,
    });
    if (error) {
      if (error.message.includes("not_found")) return { status: "expired" };
      if (error.code === "23505") continue;
      throw new Error(`Kod za prijavu nije izdan: ${error.message}`);
    }
    claimed = data?.[0] ?? null;
  }
  if (!claimed) {
    throw new Error("Kod za prijavu nije izdan.");
  }

  const date = new Intl.DateTimeFormat("hr-HR", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Zagreb" }).format(
    new Date(claimed.valid_to ?? validTo),
  );
  const vars = { percent: CORRECTION_DISCOUNT_PCT, code: claimed.code, date };
  const { html, text } = renderEmail({
    heading: t.email.heading,
    paragraphs: [t.email.received, fill(t.email.code, vars), fill(t.email.howTo, vars)],
    button: { label: t.email.button, url: `${env.siteUrl}/primjer` },
    footnote: t.email.footnote,
  });
  await sendEmail({ to: input.email, subject: fill(t.email.subject, vars), html, text });

  if (input.newsletter) {
    // Newsletter ima vlastitu potvrdu e-mailom; kod je poslan i ako prijava na newsletter ne uspije.
    await subscribe(input.email, "ispravak", t.newsletter).catch((failure) => {
      console.error("[ispravci] prijava na newsletter nije uspjela", failure);
    });
  }
  return { status: "sent" };
}
