/** Provjera prijave netočnog podatka; dijele je obrazac i poslužitelj. */

export type MessageCheck = { ok: true; message: string } | { ok: false };

export function checkCorrectionMessage(input: unknown): MessageCheck {
  const message = typeof input === "string" ? input.normalize("NFC").replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim() : "";
  const length = [...message].length;
  return length >= 10 && length <= 2000 ? { ok: true, message } : { ok: false };
}

/** Na što se prijava odnosi (naziv ustanove, naslov članka): kratak običan tekst ili ništa. */
export function normalizeSubject(input: unknown): string | null {
  if (typeof input !== "string") return null;
  const subject = input.normalize("NFC").replace(/\s+/g, " ").trim();
  return subject === "" ? null : [...subject].slice(0, 200).join("");
}

/** Ista provjera adrese kao za newsletter, da se obrazac i poslužitelj ne razilaze. */
export const CORRECTION_EMAIL = /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,24}$/;

export function isCorrectionEmail(value: string): boolean {
  return value.length <= 254 && CORRECTION_EMAIL.test(value);
}
