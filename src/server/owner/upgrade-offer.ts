import "server-only";
import { suggestPromoCode } from "@/lib/promo-code";
import { fill } from "@/lib/text";
import { owner as messages } from "@/messages/hr/owner";
import { EMAIL_COUPON_DAYS, EMAIL_COUPON_PCT } from "@/server/coupons";
import { renderEmail, sendEmail } from "@/server/email/send";
import { env } from "@/server/env";
import { createAdminClient } from "@/server/supabase/admin";

/**
 * Jedan e-mail vlasniku besplatnog spomena (odluka vlasnika 14. 12. 2026.): što donosi Memorijal i
 * kod od 30 %. Šalje se najranije dva dana nakon objave i potvrde adrese, samo potvrđenoj adresi i
 * samo jednom po vlasniku (zapis u `upgrade_offers` nastaje prije slanja). Bez roka i bez požurivanja.
 */

const t = messages.upgradeOffer;
const DELAY_MS = 2 * 24 * 60 * 60 * 1000;
const BATCH = 100;

export type UpgradeOfferSummary = { candidates: number; sent: number; skipped: number; failed: number };

function formatDay(iso: string): string {
  return new Intl.DateTimeFormat("hr-HR", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Zagreb" }).format(new Date(iso));
}

export async function sendUpgradeOffers(now: Date = new Date()): Promise<UpgradeOfferSummary> {
  const admin = createAdminClient();
  const summary: UpgradeOfferSummary = { candidates: 0, sent: 0, skipped: 0, failed: 0 };
  const cutoff = new Date(now.getTime() - DELAY_MS).toISOString();

  const { data: memorials, error } = await admin
    .from("memorials")
    .select("id, owner_id, name, published_at")
    .eq("status", "published")
    .eq("tier", "free")
    .lte("published_at", cutoff)
    .order("published_at")
    .limit(BATCH * 5);
  if (error) {
    throw new Error(`ponuda Memorijala: spomeni: ${error.message}`);
  }
  // Jedan e-mail po vlasniku: prvi (najstariji) besplatni spomen.
  const byOwner = new Map<string, { id: string; name: string }>();
  for (const memorial of memorials ?? []) {
    if (!byOwner.has(memorial.owner_id)) {
      byOwner.set(memorial.owner_id, { id: memorial.id, name: memorial.name });
    }
  }
  const ownerIds = [...byOwner.keys()];
  if (ownerIds.length === 0) {
    return summary;
  }
  const { data: done, error: doneError } = await admin.from("upgrade_offers").select("user_id").in("user_id", ownerIds);
  if (doneError) {
    throw new Error(`ponuda Memorijala: poslane: ${doneError.message}`);
  }
  const already = new Set((done ?? []).map((row) => row.user_id));

  for (const ownerId of ownerIds.filter((id) => !already.has(id)).slice(0, BATCH)) {
    summary.candidates += 1;
    const memorial = byOwner.get(ownerId)!;
    const { data: userData, error: userError } = await admin.auth.admin.getUserById(ownerId);
    const user = userError ? null : userData.user;
    // Samo potvrđena adresa, i to potvrđena barem dva dana.
    if (!user || user.is_anonymous || !user.email || !user.email_confirmed_at || user.email_confirmed_at > cutoff) {
      summary.skipped += 1;
      continue;
    }
    // Zapis prije slanja: ponovljeno pokretanje istog dana ne šalje drugi e-mail.
    const { data: claimed, error: claimError } = await admin
      .from("upgrade_offers")
      .upsert({ user_id: ownerId, memorial_id: memorial.id }, { onConflict: "user_id", ignoreDuplicates: true })
      .select("user_id");
    if (claimError || !claimed || claimed.length === 0) {
      summary.skipped += 1;
      continue;
    }
    try {
      const validTo = new Date(now.getTime() + EMAIL_COUPON_DAYS * 24 * 60 * 60 * 1000).toISOString();
      const { data: coupon, error: couponError } = await admin.rpc("issue_email_coupon", {
        p_email: user.email,
        p_code: suggestPromoCode(),
        p_percent: EMAIL_COUPON_PCT,
        p_valid_to: validTo,
        p_source: "spomen",
      });
      const issued = couponError ? null : (coupon?.[0] ?? null);
      const paragraphs = [fill(t.intro, { name: memorial.name }), ...t.features.map((line) => `– ${line}`)];
      if (issued) {
        paragraphs.push(fill(t.code, { percent: EMAIL_COUPON_PCT, code: issued.code, date: formatDay(issued.valid_to ?? validTo) }));
      }
      const { html, text } = renderEmail({
        heading: t.heading,
        paragraphs,
        button: {
          label: t.button,
          url: `${env.siteUrl}/izradi/${memorial.id}/pregled?utm_source=email&utm_medium=ponuda&utm_campaign=memorijal`,
        },
        footnote: t.footnote,
      });
      await sendEmail({ to: user.email, subject: fill(t.subject, { name: memorial.name }), html, text });
      summary.sent += 1;
    } catch (failure) {
      console.error("[ponuda] e-mail nije poslan", failure);
      summary.failed += 1;
    }
  }
  return summary;
}
