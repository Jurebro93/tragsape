import "server-only";
import { suggestPromoCode } from "@/lib/promo-code";
import { fill } from "@/lib/text";
import { newsletter as t } from "@/messages/hr/newsletter";
import { renderEmail, sendEmail } from "@/server/email/send";
import { env } from "@/server/env";
import { createAdminClient } from "@/server/supabase/admin";

/**
 * Kodovi za popust vezani uz e-mail adresu (odluka vlasnika 14. 12. 2026.): uz potvrđenu prijavu na
 * newsletter i uz prijavu netočnog podatka. Jednokratni su; adresa ima najviše jedan neiskorišten.
 */

/** Popust u postocima i trajanje koda od izdavanja. */
export const EMAIL_COUPON_PCT = 30;
export const EMAIL_COUPON_DAYS = 365;

function formatDay(iso: string): string {
  return new Intl.DateTimeFormat("hr-HR", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Zagreb" }).format(new Date(iso));
}

/**
 * Kod uz potvrđenu prijavu na newsletter. Stranica potvrde kaže da je kod poslan, pa se e-mail šalje i
 * kad adresa već ima neiskorišten kod (npr. uz prijavu netočnog podatka): stiže taj isti, bez novog.
 */
export async function issueNewsletterCoupon(email: string): Promise<void> {
  const admin = createAdminClient();
  const validTo = new Date(Date.now() + EMAIL_COUPON_DAYS * 24 * 60 * 60 * 1000).toISOString();
  let issued: { code: string; valid_to: string | null; reused: boolean } | null = null;
  // Novi kod se može slučajno poklopiti s postojećim; tada se pokuša s drugim.
  for (let attempt = 0; attempt < 3 && !issued; attempt += 1) {
    const { data, error } = await admin.rpc("issue_email_coupon", {
      p_email: email,
      p_code: suggestPromoCode(),
      p_percent: EMAIL_COUPON_PCT,
      p_valid_to: validTo,
      p_source: "newsletter",
    });
    if (error) {
      if (error.code === "23505") continue;
      throw new Error(`Kod uz newsletter nije izdan: ${error.message}`);
    }
    issued = data?.[0] ?? null;
  }
  if (!issued) {
    return;
  }
  const vars = { percent: EMAIL_COUPON_PCT, code: issued.code, date: formatDay(issued.valid_to ?? validTo) };
  const { html, text } = renderEmail({
    heading: t.coupon.heading,
    paragraphs: [t.coupon.confirmed, fill(t.coupon.code, vars), fill(t.coupon.howTo, vars)],
    button: { label: t.coupon.button, url: `${env.siteUrl}/izradi?utm_source=newsletter&utm_medium=email&utm_campaign=kod-30` },
    footnote: t.coupon.footnote,
  });
  await sendEmail({ to: email, subject: fill(t.coupon.subject, vars), html, text });
}
