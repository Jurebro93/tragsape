import { json, refuse } from "@/app/api/cron/authorize";
import { sendDueGifts } from "@/server/checkout/after-payment";
import { checkPendingOrders, sendDueOrderIssues, type StripeCheckSummary } from "@/server/checkout/order-alerts";
import { sendDueReceipts } from "@/server/checkout/receipt";
import { purgePendingFlowers, sendDueAnniversaries } from "@/server/meadow";
import { sendDueReminders, type ReminderSummary } from "@/server/owner/reminders";
import { sendUpgradeOffers, type UpgradeOfferSummary } from "@/server/owner/upgrade-offer";
import { purgePetPhotos, sendDuePetPhotoNotices } from "@/server/pet-photos";
import { reportDailyRun, type DailyPart } from "./report";

/**
 * Dnevni zakazani posao: godišnji podsjetnici, pokloni kojima je došao zakazani datum i brisanje
 * tragova s livade koji nisu potvrđeni u roku, uz godišnje podsjetnike za tragove na livadi i
 * jednokratnu ponudu Memorijala vlasnicima besplatnih spomena. Na kraju idu potvrde kupnje i dojave koje
 * nisu otišle odmah, obavijesti o objavljenim fotografijama ljubimaca, jednokratni pozivi u galeriju, brisanje
 * fotografija kojima je istekao rok te usporedba narudžbi na čekanju sa Stripeom.
 * Pozivatelj se predstavlja zaglavljem `Authorization: Bearer <CRON_SECRET>`.
 *
 * Odgovor: 503 dok tajna nije postavljena, 401 za pogrešnu tajnu, 200 sa zbrojem, 500 ako neki
 * dio nije dovršen ili neki podsjetnik ili poklon nije poslan. Ponovni poziv je siguran: ni podsjetnik
 * ni poklon ne šalju se dvaput. Svako pokretanje se zapisuje, a neuspjeh javlja vlasniku (`report.ts`).
 */

async function run(request: Request): Promise<Response> {
  const refused = refuse(request);
  if (refused) {
    return refused;
  }

  const startedAt = new Date();
  let reminders: ReminderSummary | null = null;
  let gifts: { sent: number; failed: number } | null = null;
  const errors: DailyPart[] = [];
  try {
    reminders = await sendDueReminders();
    // Podsjetnik vrijedi samo danas: 500 traži ponovni poziv istog dana (`tragsape-cron.service`).
    if (reminders.failed > 0) {
      errors.push("reminders");
    }
  } catch (error) {
    errors.push("reminders");
    console.error("[cron] podsjetnici nisu dovršeni", error);
  }
  try {
    gifts = await sendDueGifts();
    if (gifts.failed > 0) {
      errors.push("gifts");
    }
  } catch (error) {
    errors.push("gifts");
    console.error("[cron] pokloni nisu poslani", error);
  }
  let anniversaries: number | null = null;
  try {
    anniversaries = await sendDueAnniversaries();
  } catch (error) {
    errors.push("meadow-anniversaries");
    console.error("[cron] godišnji podsjetnici s livade nisu poslani", error);
  }
  let purged: number | null = null;
  try {
    purged = await purgePendingFlowers();
  } catch (error) {
    errors.push("meadow");
    console.error("[cron] nepotvrđeni tragovi s livade nisu obrisani", error);
  }
  let offers: UpgradeOfferSummary | null = null;
  try {
    offers = await sendUpgradeOffers();
  } catch (error) {
    errors.push("offers");
    console.error("[cron] ponude Memorijala nisu poslane", error);
  }
  let receipts: { sent: number; failed: number } | null = null;
  try {
    receipts = await sendDueReceipts();
  } catch (error) {
    errors.push("receipts");
    console.error("[cron] potvrde kupnje nisu poslane", error);
  }
  let orderIssues: { sent: number; failed: number } | null = null;
  try {
    orderIssues = await sendDueOrderIssues();
  } catch (error) {
    errors.push("order-issues");
    console.error("[cron] dojave o plaćanjima nisu poslane", error);
  }
  let petPhotos: { sent: number; deleted: number; failed: number } | null = null;
  try {
    const purgedPhotos = await purgePetPhotos();
    const notices = await sendDuePetPhotoNotices();
    petPhotos = { sent: notices.sent, deleted: purgedPhotos.deleted, failed: purgedPhotos.failed + notices.failed };
  } catch (error) {
    errors.push("pet-photos");
    console.error("[cron] fotografije ljubimaca nisu obrađene", error);
  }
  // Stripe je zadnji: ako ne odgovara, sve ostalo je već obavljeno.
  let stripe: StripeCheckSummary | null = null;
  try {
    stripe = await checkPendingOrders();
    if (stripe && stripe.failed > 0) {
      errors.push("stripe");
    }
  } catch (error) {
    errors.push("stripe");
    console.error("[cron] narudžbe nisu uspoređene sa Stripeom", error);
  }

  const summary = { reminders, gifts, meadow: { purged, anniversaries }, offers, receipts, orderIssues, petPhotos, stripe };
  // Ove poruke imaju vlastiti razmak između pokušaja, pa ne traže ponovni poziv, ali vlasnik za njih mora znati.
  const failedParts = [...errors];
  if (offers && offers.failed > 0) failedParts.push("offers");
  if (receipts && receipts.failed > 0) failedParts.push("receipts");
  if (orderIssues && orderIssues.failed > 0) failedParts.push("order-issues");
  if (petPhotos && petPhotos.failed > 0) failedParts.push("pet-photos");
  await reportDailyRun({ startedAt, summary, failedParts });

  return json({ ok: errors.length === 0, ...summary, errors }, errors.length === 0 ? 200 : 500);
}

export async function POST(request: Request): Promise<Response> {
  return run(request);
}

export async function GET(request: Request): Promise<Response> {
  return run(request);
}
