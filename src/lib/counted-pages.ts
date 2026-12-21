/**
 * Stranice čija otvaranja broji `/api/brojac` (lijevak u adminu). Isti popis čuva i baza
 * (`page_views_daily_page_check`), pa nova stranica traži i migraciju.
 */
export const COUNTED_PAGES = ["/", "/izradi", "/livada", "/cjenik", "/primjer", "/poklon", "/popust"] as const;
export type CountedPage = (typeof COUNTED_PAGES)[number];

export function isCountedPage(value: unknown): value is CountedPage {
  return typeof value === "string" && (COUNTED_PAGES as readonly string[]).includes(value);
}

/**
 * Brojke ponude koje se u adminu prikazuju, a aplikacija ih još ne šalje. Zasad nema nijedne: sve
 * stranice ponude imaju brojač, a pregled izrade javlja otvaranje kartice Memorijala. Nova brojka
 * bez slanja upisuje se ovdje, da u adminu ne piše nula umjesto „još se ne mjeri”.
 */
export const OFFER_COUNTS_NOT_SENT: readonly string[] = [];

/**
 * Smije li se brojka prikazati kao izmjerena. Nula za stavku koja se još ne šalje nije „nitko nije
 * otvorio”, nego „ne mjeri se”; čim stigne prvi zapis, brojka se prikazuje.
 */
export function isOfferCountMeasured(key: string, count: number): boolean {
  return count > 0 || !OFFER_COUNTS_NOT_SENT.includes(key);
}
