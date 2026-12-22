import type { Route } from "next";

/**
 * Adresa unutar vlastite stranice iz nepouzdanog unosa (parametar `dalje`, povratak s naplate), ili null.
 *
 * Preglednik iz adrese briše tabulator i prijelom retka, a obrnutu kosu crtu čita kao običnu, pa
 * „/<TAB>/zlo.example” postaje „//zlo.example”, tuđa domena. Zato se kontrolni znakovi odbijaju, a
 * ostatak se razriješi kao u pregledniku i usporedi s vlastitom adresom. Provjerava se i razriješena
 * putanja, jer i „/.//zlo.example” završi kao „//zlo.example”.
 */
export function sameSiteUrl(value: unknown, siteUrl: string): URL | null {
  if (typeof value !== "string" || !value.startsWith("/") || /[\\\p{Cc}]/u.test(value)) {
    return null;
  }
  try {
    const base = new URL(siteUrl);
    const url = new URL(value, base);
    return url.origin === base.origin && !url.pathname.startsWith("//") ? url : null;
  } catch {
    return null;
  }
}

/** Stranica prijave s adresom na koju se nakon nje ide; bez adrese ostaje čista. */
export function withNextPath(page: "/prijava" | "/prijava/lozinka" | "/prijava/nova-lozinka", next: string): Route {
  return (next === "" ? page : `${page}?dalje=${encodeURIComponent(next)}`) as Route;
}
