/**
 * Imenik veterinara: vrste ustanova, grupiranje po županiji i gradu, poveznica na kartu.
 * Čista logika bez I/O; podaci dolaze iz `content/imenik/veterinari.json` (skripta
 * `scripts/imenik-veterinari.py`, službeni upisnik Ministarstva na data.gov.hr).
 */

export type VetKind = "ambulanta" | "praksa" | "stanica" | "klinika" | "bolnica";

export type VetEntry = {
  id: string;
  kind: VetKind;
  practiceType: string | null;
  name: string;
  street: string;
  postalCode: string;
  city: string;
  county: string;
  countySlug: string;
  citySlug: string;
  phone: string;
  email: string;
  website: string;
  lat: number | null;
  lng: number | null;
  /** Veterinar na farmi ili u industriji (`farmAndIndustry` u `content/imenik/ispravci.json`): zasebna kategorija. */
  farm?: boolean;
};

export type VetSource = {
  title: string;
  url: string;
  license: string;
  versions: Partial<Record<VetKind, string>>;
  fetchedOn: string;
};

/**
 * Stranice pojedinih ustanova zasad nisu za tražilice: domena je nova, a stotine stranica odjednom
 * mogu izgledati kao masovno generiran sadržaj. Vlasnik je 30. 11. 2026. odlučio da se to preispita
 * nakon 30 dana. Kad se ovo prebaci na `true`, stranice dobivaju index i ulaze u sitemap.
 */
export const VET_ENTRY_PAGES_INDEXED = false;

/**
 * Stranice po vrsti, redom kojim se prikazuju. Klinike i bolnice dijele stranicu jer ih je malo.
 * Farme i industrija (odluka vlasnika 18. 12. 2026.) su zadnje: upisnik ih vodi kao ambulante, ali
 * vlasnicima kućnih ljubimaca obično ne služe.
 */
export const VET_GROUPS = ["ambulante", "prakse", "klinike-i-bolnice", "stanice", "farme-i-industrija"] as const;
export type VetGroup = (typeof VET_GROUPS)[number];
export const FARM_GROUP = "farme-i-industrija" satisfies VetGroup;

/** Vrste iz upisnika po stranici; za farme samo za rečenicu o izvoru, jer njih određuje popis ispravaka. */
export const VET_GROUP_KINDS: Record<VetGroup, VetKind[]> = {
  ambulante: ["ambulanta"],
  prakse: ["praksa"],
  "klinike-i-bolnice": ["klinika", "bolnica"],
  stanice: ["stanica"],
  "farme-i-industrija": ["ambulanta", "praksa", "stanica"],
};

export function groupOfKind(kind: VetKind): VetGroup {
  return VET_GROUPS.find((group) => group !== FARM_GROUP && VET_GROUP_KINDS[group].includes(kind)) ?? "ambulante";
}

/** Stranica na kojoj je ustanova: farme i industrija zasebno, ostale po vrsti iz upisnika. */
export function groupOfEntry(entry: Pick<VetEntry, "kind" | "farm">): VetGroup {
  return entry.farm ? FARM_GROUP : groupOfKind(entry.kind);
}

export function isVetGroup(value: string): value is VetGroup {
  return (VET_GROUPS as readonly string[]).includes(value);
}

export function entriesOfGroup(entries: VetEntry[], group: VetGroup): VetEntry[] {
  return entries.filter((entry) => groupOfEntry(entry) === group);
}

export type CityGroup = { city: string; entries: VetEntry[] };
export type CountyGroup = { county: string; countySlug: string; cities: CityGroup[]; count: number };

/** Županije abecedno (Grad Zagreb prvi, jer ima najviše ustanova), unutar njih gradovi abecedno. */
export function groupByCounty(entries: VetEntry[]): CountyGroup[] {
  const byCounty = new Map<string, Map<string, VetEntry[]>>();
  for (const entry of entries) {
    const cities = byCounty.get(entry.county) ?? new Map<string, VetEntry[]>();
    const list = cities.get(entry.city) ?? [];
    list.push(entry);
    cities.set(entry.city, list);
    byCounty.set(entry.county, cities);
  }
  const collator = new Intl.Collator("hr");
  return [...byCounty.entries()]
    .map(([county, cities]) => {
      const cityGroups = [...cities.entries()]
        .map(([city, list]) => ({ city, entries: [...list].sort((a, b) => collator.compare(a.name, b.name)) }))
        .sort((a, b) => collator.compare(a.city, b.city));
      return {
        county,
        countySlug: cityGroups[0].entries[0].countySlug,
        cities: cityGroups,
        count: cityGroups.reduce((sum, group) => sum + group.entries.length, 0),
      };
    })
    .sort((a, b) => (a.county === "Grad Zagreb" ? -1 : b.county === "Grad Zagreb" ? 1 : collator.compare(a.county, b.county)));
}

/** Adresa za kartu: koordinate iz upisnika kad postoje, inače pretraga po adresi. */
export function mapsUrl(entry: Pick<VetEntry, "lat" | "lng" | "name" | "street" | "postalCode" | "city">): string {
  if (entry.lat !== null && entry.lng !== null) {
    return `https://www.google.com/maps/search/?api=1&query=${entry.lat},${entry.lng}`;
  }
  const query = [entry.name, entry.street, `${entry.postalCode} ${entry.city}`].filter(Boolean).join(", ");
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
}

/** Broj koji se može nazvati: +385 i sedam do devet znamenki; iza zagrebačkog 1 uvijek ih je točno sedam. */
const CALLABLE = /^\+385(?:1\d{7}|[2-9]\d{6,8})$/;

/**
 * Brojevi iz upisnika bivaju odvojeni točkom-zarezom, zarezom ili samo razmakom ispred novog pozivnog
 * broja („01/2915-988 091/545-7954”); za poziv treba svaki zasebno. Krnji broj, koji se ne bi mogao
 * nazvati, nema `tel` i prikazuje se kao običan tekst.
 */
export function phoneNumbers(phone: string): Array<{ label: string; tel: string | null }> {
  return phone
    .split(/[;,]|\s{2,}|\s+(?=0\d{1,2}\/)/)
    .map((part) => part.trim())
    .filter((part) => /\d{6,}/.test(part.replace(/\D/g, "")))
    .map((label) => {
      const digits = label.replace(/[^\d+]/g, "");
      const tel = digits.startsWith("0") ? `+385${digits.slice(1)}` : digits.startsWith("385") ? `+${digits}` : digits;
      return { label, tel: CALLABLE.test(tel) ? tel : null };
    });
}

/** E-mail iz upisnika samo ako ima oblik adrese; ondje stoje i krnji zapisi („ne”, „vet.amb”, točka ispred znaka @). */
export function directoryEmail(email: string): string | null {
  const clean = email.trim();
  return /^[^\s@]*[^\s@.]@[a-z0-9.-]+\.[a-z]{2,24}$/i.test(clean) ? clean : null;
}

/** Za pretragu: mala slova bez dijakritike, da „cakovec” nađe „Čakovec”. */
export function searchKey(text: string): string {
  return text
    .toLowerCase()
    .replace(/đ/g, "dj")
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "");
}

/** Ključ zapisa za pretragu: „đ” i kao „dj” i kao „d”, da Đakovo nađu i „djakovo” i „dakovo”. */
export function searchIndexKey(text: string): string {
  return `${searchKey(text)} ${searchKey(text.replace(/đ/gi, "d"))}`;
}

/** Krematorij, groblje ili organizator kremacije; podaci iz `content/imenik/krematoriji.json`. */
export type CremationKind = "krematorij" | "groblje" | "posrednik";
export const CREMATION_KINDS: CremationKind[] = ["krematorij", "groblje", "posrednik"];

export type CremationEntry = {
  name: string;
  kind: CremationKind;
  city: string;
  address: string | null;
  postal_code: string | null;
  county: string | null;
  phone: string | null;
  email: string | null;
  website: string | null;
  pickup: string | null;
  services: string | null;
  prices: string[] | null;
  price_url: string | null;
  sources: Array<{ url: string; title: string; accessed_on: string; claim: string }>;
  note: string | null;
  /** Unos koji nije potvrđen (npr. tvrtka koja možda još ne radi) ostaje u datoteci, ali se ne prikazuje. */
  published: boolean;
};
