import "server-only";
import { getViewer } from "@/server/auth";
import { actionIpHash, withinRateLimit } from "@/server/public/visitor";

/**
 * Koliko novih anonimnih sesija smije otvoriti jedna adresa na sat. Supabase broji anonimne prijave po
 * adresi, a sve dolaze s adrese poslužitelja, pa bi jedan posjetitelj inače potrošio kvotu svima.
 * Blago je jer iza iste adrese zna biti cijela mobilna mreža; tko već ima sesiju, ne broji se.
 */
const NEW_SESSIONS_PER_HOUR = 20;

/** Smije li ovaj posjetitelj otvoriti sesiju: ima je već, ili je unutar granice. Zove se prije `ensureViewer`. */
export async function newSessionAllowed(): Promise<boolean> {
  return (await getViewer()) !== null || (await withinRateLimit(`nacrt-ip:${await actionIpHash()}`, 3600, NEW_SESSIONS_PER_HOUR));
}
