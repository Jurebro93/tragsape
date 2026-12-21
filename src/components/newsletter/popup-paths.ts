/**
 * Stranice na kojima se skočna prijava na newsletter ne nudi. Čista logika, bez preglednika, da se
 * može provjeriti testom.
 *
 * - Spomen ljubimca, izrada, račun, prijava, plaćanje, admin i sam newsletter: skočni prozor usred
 *   tuge ili posla bio bi neprimjeren.
 * - Naslovnica, Livada, primjer i cjenik: ondje posjetitelj bira prvi korak (trag, spomen, paket),
 *   pa ga prozor ne smije prekinuti. Prijava na newsletter na tim stranicama ostaje u samoj stranici.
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
] as const;

export function newsletterPopupExcluded(path: string): boolean {
  if (path === "" || path === "/") {
    return true;
  }
  return EXCLUDED_PREFIXES.some((prefix) => path === prefix || path.startsWith(`${prefix}/`));
}
