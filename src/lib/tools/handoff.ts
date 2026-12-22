/**
 * Prijenos teksta iz alata na sljedeći korak (posveta u izradu spomena, poruka sućuti u poklon).
 * Tekst nikad ne ide u adresu: pamti se samo u memoriji ove kartice preglednika, do prvog čitanja.
 * Ne sprema se u preglednik (nema `localStorage` ni kolačića), pa nestaje s ponovnim učitavanjem.
 * U adresu smije samo oznaka alata (`iz`, `cta`), a ime ljubimca za `/izradi` ide iza znaka `#`,
 * koji ta stranica sama makne prije mjerenja (`src/components/consent/private-hash.ts`).
 * Čista logika, dijeli se s klijentom.
 */
import { draftPrefillHash } from "@/lib/draft-prefill";
import { DEDICATION_MAX } from "@/lib/tools/dedication";

/** Najveća duljina osobne poruke uz poklon; ista je kao na polju obrasca za poklon. */
export const GIFT_MESSAGE_MAX = 1000;

export type HandoffKind = "dedication" | "giftMessage";

const LIMITS: Record<HandoffKind, number> = {
  dedication: DEDICATION_MAX,
  giftMessage: GIFT_MESSAGE_MAX,
};

const carried = new Map<HandoffKind, string>();

/** Uklanja upravljačke znakove (osim novog retka) i krati na dopuštenu duljinu. */
export function cleanHandoff(kind: HandoffKind, text: string): string {
  return text
    .replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, " ")
    .trim()
    .slice(0, LIMITS[kind])
    .trim();
}

/** Pamti tekst za sljedeću stranicu. Prazan tekst briše ono što je bilo zapamćeno. */
export function stashHandoff(kind: HandoffKind, text: string): void {
  const clean = cleanHandoff(kind, text);
  if (clean === "") {
    carried.delete(kind);
  } else {
    carried.set(kind, clean);
  }
}

/** Čeka li tekst na sljedeću stranicu; ne briše ga. */
export function hasHandoff(kind: HandoffKind): boolean {
  return carried.has(kind);
}

/** Zapamćeni tekst, jednom; nakon čitanja se zaboravlja. Prazan niz kad ga nema. */
export function takeHandoff(kind: HandoffKind): string {
  const text = carried.get(kind) ?? "";
  carried.delete(kind);
  return text;
}

/** Oznaka alata u upitu adrese (postojeća atribucija `iz` i `cta`). Nikad ne nosi sadržaj. */
function attributed(path: string, slug: "posveta" | "sucut", cta: string): string {
  return `${path}?${new URLSearchParams({ iz: `alat-${slug}`, cta }).toString()}`;
}

/**
 * Adresa izrade spomena nakon alata za posvetu. Ime ljubimca ide iza `#` (kao s Livade), posveta
 * uopće nije u adresi.
 */
export function dedicationContinueHref(petName: string): string {
  return `${attributed("/izradi", "posveta", "nastavi")}${draftPrefillHash({ name: petName })}`;
}

/** Adresa poklona nakon alata za sućut: samo oznaka alata, bez imena i bez poruke. */
export function condolenceGiftHref(): string {
  return attributed("/poklon", "sucut", "poklon-uz-poruku");
}
