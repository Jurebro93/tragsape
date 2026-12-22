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
 * samo jednom po vlasniku (zapis u `upgrade_offers` nastaje prije slanja). Ako servis za e-mail odbije
 * poruku, zapis dobiva `failed_at` i slanje se ponavlja pri sljedećem pokretanju, najviše nekoliko puta;
 * poslana poruka dobiva `delivered_at` i više se ne šalje. Bez roka i bez požurivanja.
 */

const t = messages.upgradeOffer;
const DELAY_MS = 2 * 24 * 60 * 60 * 1000;
/** Najviše ponuda u jednom pokretanju. Broje se pokušaji slanja, ne pregledani vlasnici. */
const BATCH = 100;
const PAGE_SIZE = 500;
const ID_CHUNK = 100;
/** Neuspjelo slanje se ponavlja tek sutradan: posao se zna pozvati više puta istog dana. */
const RETRY_AFTER_MS = 12 * 60 * 60 * 1000;
/** Koliko se puta ukupno pokušava poslati ista ponuda (prvi put i ponavljanja nakon neuspjeha). */
const MAX_ATTEMPTS = 3;

export type UpgradeOfferSummary = { candidates: number; sent: number; skipped: number; failed: number };

function formatDay(iso: string): string {
  return new Intl.DateTimeFormat("hr-HR", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Zagreb" }).format(new Date(iso));
}

/**
 * Poveznica iz ponude vodi na pregled spomena, gdje se bira paket. Kod za popust putuje u adresi
 * (`kod`) i na pregledu je već upisan; ta stranica nije praćena (`trackingAllowedPath`), a bez
 * sesije prvo traži prijavu kodom i vraća na istu adresu.
 */
export function offerUrl(memorialId: string, code: string | null): string {
  const query = new URLSearchParams();
  if (code) {
    query.set("kod", code);
  }
  query.set("utm_source", "email");
  query.set("utm_medium", "ponuda");
  query.set("utm_campaign", "memorijal");
  return `${env.siteUrl}/izradi/${memorialId}/pregled?${query}`;
}

type Admin = ReturnType<typeof createAdminClient>;
type Candidate = {
  ownerId: string;
  memorial: { id: string; name: string };
  /** Broj dosadašnjih neuspjelih pokušaja; null kad ponuda još nije pokušana. */
  failedAttempts: number | null;
};

/**
 * Vlasnici besplatnih spomena kojima je ponuda na redu, od najstarijeg spomena. Čita stranicu po
 * stranicu do kraja: vlasnici bez potvrđene adrese ostaju na popisu, pa bi ograničen upit s vremenom
 * vraćao samo njih i noviji vlasnici ponudu nikad ne bi dobili.
 */
async function* pendingOwners(admin: Admin, cutoff: string, retryBefore: string): AsyncGenerator<Candidate> {
  const seen = new Set<string>();
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data: memorials, error } = await admin
      .from("memorials")
      .select("id, owner_id, name, published_at")
      .eq("status", "published")
      .eq("tier", "free")
      .lte("published_at", cutoff)
      .order("published_at")
      .order("id")
      .range(from, from + PAGE_SIZE - 1);
    if (error) {
      throw new Error(`ponuda Memorijala: spomeni: ${error.message}`);
    }
    // Jedan e-mail po vlasniku: prvi (najstariji) besplatni spomen.
    const byOwner = new Map<string, { id: string; name: string }>();
    for (const memorial of memorials ?? []) {
      if (!seen.has(memorial.owner_id)) {
        seen.add(memorial.owner_id);
        byOwner.set(memorial.owner_id, { id: memorial.id, name: memorial.name });
      }
    }
    const ownerIds = [...byOwner.keys()];
    for (let start = 0; start < ownerIds.length; start += ID_CHUNK) {
      const chunk = ownerIds.slice(start, start + ID_CHUNK);
      const { data: done, error: doneError } = await admin
        .from("upgrade_offers")
        .select("user_id, delivered_at, failed_at, attempts")
        .in("user_id", chunk);
      if (doneError) {
        throw new Error(`ponuda Memorijala: poslane: ${doneError.message}`);
      }
      const offers = new Map((done ?? []).map((row) => [row.user_id, row]));
      for (const ownerId of chunk) {
        const offer = offers.get(ownerId);
        // Na redu su vlasnici bez zapisa i oni čije je slanje zabilježeno kao neuspjelo. Zapis bez ijedne
        // oznake (slanje prekinuto usred posla) se ne dira: ne zna se je li poruka otišla.
        const retry =
          offer &&
          offer.delivered_at === null &&
          offer.failed_at !== null &&
          new Date(offer.failed_at).toISOString() < retryBefore &&
          offer.attempts < MAX_ATTEMPTS;
        if (!offer || retry) {
          yield { ownerId, memorial: byOwner.get(ownerId)!, failedAttempts: offer ? offer.attempts : null };
        }
      }
    }
    if (!memorials || memorials.length < PAGE_SIZE) {
      return;
    }
  }
}

export async function sendUpgradeOffers(now: Date = new Date(), batch = BATCH): Promise<UpgradeOfferSummary> {
  const admin = createAdminClient();
  const summary: UpgradeOfferSummary = { candidates: 0, sent: 0, skipped: 0, failed: 0 };
  const cutoff = new Date(now.getTime() - DELAY_MS).toISOString();
  const retryBefore = new Date(now.getTime() - RETRY_AFTER_MS).toISOString();

  for await (const { ownerId, memorial, failedAttempts } of pendingOwners(admin, cutoff, retryBefore)) {
    if (summary.sent + summary.failed >= batch) {
      break;
    }
    summary.candidates += 1;
    const { data: userData, error: userError } = await admin.auth.admin.getUserById(ownerId);
    const user = userError ? null : userData.user;
    // Samo potvrđena adresa, i to potvrđena barem dva dana.
    if (!user || user.is_anonymous || !user.email || !user.email_confirmed_at || user.email_confirmed_at > cutoff) {
      summary.skipped += 1;
      continue;
    }
    // Zapis prije slanja: ponovljeno pokretanje istog dana ne šalje drugi e-mail. Kod ponavljanja
    // se oznaka neuspjeha briše uz provjeru broja pokušaja, pa dva istodobna posla ne šalju dvaput.
    const { data: claimed, error: claimError } = failedAttempts !== null
      ? await admin
          .from("upgrade_offers")
          .update({ failed_at: null, attempts: failedAttempts + 1, memorial_id: memorial.id })
          .eq("user_id", ownerId)
          .eq("attempts", failedAttempts)
          .is("delivered_at", null)
          .not("failed_at", "is", null)
          .select("user_id")
      : await admin
          .from("upgrade_offers")
          .upsert({ user_id: ownerId, memorial_id: memorial.id }, { onConflict: "user_id", ignoreDuplicates: true })
          .select("user_id");
    if (claimError || !claimed || claimed.length === 0) {
      summary.skipped += 1;
      continue;
    }
    let delivered = false;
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
      const paragraphs = [fill(t.intro, { name: memorial.name }), ...t.features.map((line) => `– ${line}`), t.same];
      if (issued) {
        paragraphs.push(fill(t.code, { percent: EMAIL_COUPON_PCT, code: issued.code, date: formatDay(issued.valid_to ?? validTo) }));
      }
      const { html, text } = renderEmail({
        heading: t.heading,
        paragraphs,
        button: {
          label: t.button,
          url: offerUrl(memorial.id, issued?.code ?? null),
        },
        footnote: t.footnote,
      });
      // Samo izričit neuspjeh se ponavlja.
      delivered = (await sendEmail({ to: user.email, subject: fill(t.subject, { name: memorial.name }), html, text })) !== false;
    } catch (failure) {
      console.error("[ponuda] e-mail nije poslan", failure);
    }
    const { error: markError } = await admin
      .from("upgrade_offers")
      .update(delivered ? { delivered_at: new Date().toISOString() } : { failed_at: new Date().toISOString() })
      .eq("user_id", ownerId);
    if (markError) {
      // Redak ostaje bez oznake, pa se ne ponavlja: bolje jedna poruka manje nego dvije.
      console.error("[ponuda] ishod slanja nije zapisan", markError.message);
    }
    if (delivered) {
      summary.sent += 1;
    } else {
      summary.failed += 1;
    }
  }
  return summary;
}
