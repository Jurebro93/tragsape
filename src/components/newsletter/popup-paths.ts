/**
 * Stranice na kojima se skočna prijava na newsletter ne nudi. Čista logika, bez preglednika, da se
 * može provjeriti testom.
 *
 * - Spomen ljubimca, izrada, račun, prijava, plaćanje, admin i sam newsletter: skočni prozor usred
 *   tuge ili posla bio bi neprimjeren.
 * - Naslovnica, Livada, primjer i cjenik: ondje posjetitelj bira prvi korak (trag, spomen, paket),
 *   pa ga prozor ne smije prekinuti. Prijava na newsletter na tim stranicama ostaje u samoj stranici.
 * - /popust: stranica je sama ta prijava, pa bi se isti obrazac otvorio preko sebe.
 * - /pokazi-ljubimca: obrazac s fotografijom već nudi newsletter, a pisanje komentara i povlačenje se ne prekidaju.
 */
const EXCLUDED_PREFIXES = [
  "/spomen",
  "/izradi",
  "/moji-ljubimci",
  "/prijava",
  "/admin",
  "/newsletter",
  "/kupnja",
  "/naplata",
  "/poklon",
  "/gesta",
  "/obitelj",
  "/livada",
  "/primjer",
  "/cjenik",
  "/popust",
  "/pokazi-ljubimca",
] as const;

export function newsletterPopupExcluded(path: string): boolean {
  if (path === "" || path === "/") {
    return true;
  }
  return EXCLUDED_PREFIXES.some((prefix) => path === prefix || path.startsWith(`${prefix}/`));
}

/**
 * Bi li prozor sada nekoga prekinuo: otvoren je dijalog (naš ili izvorni `<dialog>`), stranica je preko
 * cijelog zaslona ili je fokus u polju za upis. Ponuda se tada odgađa, ne otkazuje.
 */
export function popupWouldInterrupt(page: Pick<Document, "querySelector" | "activeElement" | "body">): boolean {
  if (page.querySelector('[aria-modal="true"], dialog[open]') || page.body.style.overflow === "hidden") {
    return true;
  }
  return page.activeElement?.matches('input, textarea, select, [contenteditable]:not([contenteditable="false"])') ?? false;
}

/** Nakon koliko provedenog vremena na stranicama na kojima se prozor nudi. */
export const POPUP_AFTER_MS = 30_000;
/** Najmanje toliko i na novoj stranici, da prozor ne iskoči čim se otvori. */
const MIN_ON_PAGE_MS = 5_000;

/** Koliko još čekati na ovoj stranici, ako je na prethodnim dopuštenim stranicama već provedeno `spentMs`. */
export function popupDelay(spentMs: number): number {
  return Math.max(MIN_ON_PAGE_MS, POPUP_AFTER_MS - spentMs);
}
