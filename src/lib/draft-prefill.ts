/**
 * Ime i vrsta ljubimca koje druga stranica (npr. Livada) prenosi na `/izradi`. Putuju iza znaka `#`,
 * koji preglednik ne šalje poslužitelju, jer su `/livada` i `/izradi` praćene stranice i ime ljubimca
 * ne smije u upit adrese. Oblik: `#ime=<encodeURIComponent>&vrsta=<ključ vrste>&izvor=livada`.
 * Čista logika, dijeli se s klijentom.
 */
import { SPECIES_KEYS, type SpeciesKey } from "@/lib/species";

export type DraftPrefill = {
  name: string;
  species: SpeciesKey | "";
  /** Oznaka izvora posjeta; u obrascu postaje polje `iz` postojeće atribucije. */
  source: string;
};

const NAME_MAX = 60;
const SOURCE_PATTERN = /^[a-z0-9_-]{1,40}$/;

function decode(value: string): string {
  try {
    return decodeURIComponent(value.replace(/\+/g, " "));
  } catch {
    return "";
  }
}

/** Čita `window.location.hash`. Vraća null kad u njemu nema ničeg upotrebljivog. */
export function readDraftPrefill(hash: string): DraftPrefill | null {
  const raw = hash.startsWith("#") ? hash.slice(1) : hash;
  if (raw === "" || raw.length > 600) {
    return null;
  }
  const values = new Map<string, string>();
  for (const part of raw.split("&")) {
    const at = part.indexOf("=");
    if (at > 0) {
      const key = part.slice(0, at);
      if (!values.has(key)) {
        values.set(key, decode(part.slice(at + 1)));
      }
    }
  }
  const name = (values.get("ime") ?? "")
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, NAME_MAX)
    .trim();
  const speciesValue = values.get("vrsta") ?? "";
  const species = (SPECIES_KEYS as readonly string[]).includes(speciesValue) ? (speciesValue as SpeciesKey) : "";
  const sourceValue = values.get("izvor") ?? "";
  const source = SOURCE_PATTERN.test(sourceValue) ? sourceValue : "";
  if (name === "" && species === "" && source === "") {
    return null;
  }
  return { name, species, source };
}

/** Dio adrese iza `#` za poveznicu prema `/izradi`; prazan niz kad nema što prenijeti. */
export function draftPrefillHash(prefill: Partial<DraftPrefill>): string {
  const parts: string[] = [];
  const name = prefill.name?.trim();
  if (name) {
    parts.push(`ime=${encodeURIComponent(name.slice(0, NAME_MAX))}`);
  }
  if (prefill.species) {
    parts.push(`vrsta=${prefill.species}`);
  }
  if (prefill.source && SOURCE_PATTERN.test(prefill.source)) {
    parts.push(`izvor=${prefill.source}`);
  }
  return parts.length > 0 ? `#${parts.join("&")}` : "";
}
