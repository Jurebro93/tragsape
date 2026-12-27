/**
 * Stranice čija otvaranja broji `/api/brojac` (lijevak i statistika u adminu). Isti popis čuva i baza
 * (`page_views_daily_page_check`), pa nova stranica traži i migraciju.
 */
export const COUNTED_PAGES = ["/", "/izradi", "/livada", "/cjenik", "/primjer", "/poklon", "/popust", "/pokazi-ljubimca", "/pokazi-ljubimca/objavi"] as const;

/**
 * Skupine stranica koje se broje jednim zbrojem: cijeli Vodič, cijeli imenik i svi javni spomeni.
 * Za spomen se nikad ne šalje koji je; uz Vodič smije ići adresa objavljenog članka.
 */
export const COUNTED_SECTIONS = ["/vodic", "/imenik", "/spomen"] as const;

export type CountedPage = (typeof COUNTED_PAGES)[number] | (typeof COUNTED_SECTIONS)[number];

export function isCountedPage(value: unknown): value is CountedPage {
  return typeof value === "string" && ([...COUNTED_PAGES, ...COUNTED_SECTIONS] as readonly string[]).includes(value);
}

/** Adresa članka iz putanje (`/vodic/{adresa}`); null za naslovnicu Vodiča i stranice tema. */
export function articleSlugFromPath(pathname: string): string | null {
  return /^\/vodic\/([a-z0-9]+(?:-[a-z0-9]+)*)\/?$/.exec(pathname)?.[1] ?? null;
}

/**
 * Roboti koji se sami predstavljaju (tražilice, pregledi poveznica, nadzor). Oznaka preglednika se samo
 * pročita, nigdje se ne sprema. „Cubot” je marka mobitela, a ne robot.
 */
const BOT_PATTERN =
  /(?<!cu)bot|crawl|spider|slurp|headless|lighthouse|pagespeed|externalhit|externalagent|facebookcatalog|inspectiontool|googleother|link ?preview|monitor|curl|wget|python|axios|phantomjs/i;

export function isKnownBot(userAgent: string | null): boolean {
  return !userAgent || BOT_PATTERN.test(userAgent);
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
