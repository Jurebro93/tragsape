/**
 * Privola za kolačiće trećih strana (Meta Pixel i Google Analytics 4). Bez izričitog „Prihvaćam”
 * ništa se ne učitava.
 * Čista logika; pohrana i učitavanje su u `src/components/consent/`.
 */

export const CONSENT_KEY = "trag-sape-privola";
export const CONSENT_EVENT = "trag-sape-privola";
export type Consent = "granted" | "denied";

export function parseConsent(value: string | null): Consent | null {
  return value === "granted" || value === "denied" ? value : null;
}

/**
 * Stranice na kojima se Pixel i GA4 smiju učitati: samo javne informativne stranice. Nikad spomeni,
 * poveznice „samo s linkom”, nacrti, račun, prijava, plaćanje, stranice cvjetova na livadi ni admin:
 * ondje su tuđa tuga, ključevi za dijeljenje i osobni podaci. Iz galerije ljubimaca prolaze samo popis i
 * obrazac: stranica pojedine fotografije nosi ime ljubimca, a `/moja` i `/povuci` ključ.
 */
// Stranica zahvale nakon plaćanja (odluka vlasnika 15. 12. 2026.) prima samo događaj kupnje, bez podataka o kupcu.
const ALLOWED_EXACT = new Set(["/", "/cjenik", "/primjer", "/livada", "/donacije", "/o-nama", "/izradi", "/alati", "/vodic", "/imenik", "/naplata/uspjeh", "/popust", "/pokazi-ljubimca", "/pokazi-ljubimca/objavi"]);
const ALLOWED_PREFIXES = ["/vodic/", "/alati/", "/imenik/"];

export function trackingAllowedPath(path: string): boolean {
  const clean = path.split(/[?#]/)[0].replace(/\/+$/, "") || "/";
  return ALLOWED_EXACT.has(clean) || ALLOWED_PREFIXES.some((prefix) => clean.startsWith(prefix));
}

/**
 * Stranice s kojih se šalje pregled stranice (PageView, page_view). Na stranici zahvale nakon plaćanja
 * skripte se učitaju samo zbog događaja kupnje: pregled bi Meti i Googleu poslao oznaku narudžbe iz
 * adrese i kad kupnje nema (narudžba na čekanju ili s vraćenim novcem).
 */
export function pageViewAllowedPath(path: string): boolean {
  return trackingAllowedPath(path) && !/^\/naplata(\/|$)/.test(path.split(/[?#]/)[0]);
}

/** ID Pixela je javan (vidi se u izvoru stranice), ali mora biti samo znamenke. */
export function validPixelId(value: string | undefined): string | null {
  return value && /^\d{10,20}$/.test(value.trim()) ? value.trim() : null;
}

/** ID mjerenja za GA4 je javan (vidi se u izvoru stranice), oblika „G-” i velika slova ili znamenke. */
export function validGaId(value: string | undefined): string | null {
  const id = value?.trim().toUpperCase();
  return id && /^G-[A-Z0-9]{4,16}$/.test(id) ? id : null;
}
