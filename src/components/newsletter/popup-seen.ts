/** Oznaka da ponudu newslettera u ovom posjetu ne treba (ponovno) pokazati: prikazana je ili je prijava poslana. */
const SEEN_KEY = "ts-newsletter-ponuda";

export function newsletterOfferSeen(): boolean {
  try {
    return window.sessionStorage.getItem(SEEN_KEY) === "1";
  } catch {
    return false;
  }
}

export function markNewsletterOfferSeen(): void {
  try {
    window.sessionStorage.setItem(SEEN_KEY, "1");
  } catch {
    // Bez pohrane se ponuda samo može ponoviti u istom posjetu.
  }
}
