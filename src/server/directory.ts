import "server-only";
import cremation from "../../content/imenik/krematoriji.json";
import corrections from "../../content/imenik/ispravci.json";
import data from "../../content/imenik/veterinari.json";
import type { CremationEntry, VetEntry, VetKind, VetSource } from "@/lib/directory";

/**
 * Imenik veterinara iz službenog upisnika. Podaci su u repozitoriju (`content/imenik/veterinari.json`)
 * i osvježavaju se skriptom `scripts/imenik-veterinari.py`, pa su stranice statične. Zapisi navedeni u
 * `content/imenik/ispravci.json` (npr. ustanova koja više ne radi) se ne prikazuju, a polja
 * navedena ondje (npr. web stranica koja više ne postoji) zamjenjuju ona iz upisnika. Zapisi s popisa
 * `farmAndIndustry` (veterinari na farmama i u industriji) dobivaju `farm: true` i svoju stranicu.
 */

const hidden = new Set(corrections.hidden.map((entry) => entry.id));
const farms = new Set(corrections.farmAndIndustry.map((entry) => entry.id));
type Fix = Partial<Pick<VetEntry, "name" | "phone" | "email" | "website" | "street" | "postalCode" | "lat" | "lng">>;
const FIXABLE = ["name", "phone", "email", "website", "street", "postalCode", "lat", "lng"] as const;
const fields: Record<string, Fix> = corrections.fields;
const entries = (data.entries as VetEntry[])
  .filter((entry) => !hidden.has(entry.id))
  .map((entry) => {
    const farm = farms.has(entry.id) ? { farm: true } : {};
    const fix = fields[entry.id];
    if (!fix) return { ...entry, ...farm };
    const patch = Object.fromEntries(FIXABLE.filter((key) => fix[key] !== undefined).map((key) => [key, fix[key]]));
    return { ...entry, ...patch, ...farm };
  });
const byId = new Map(entries.map((entry) => [entry.id, entry]));

export function listVets(): VetEntry[] {
  return entries;
}

export function getVet(id: string): VetEntry | null {
  return byId.get(id) ?? null;
}

export function vetSource(): VetSource {
  return data.source as VetSource;
}

/** Najnovija verzija upisnika među vrstama, za rečenicu o izvoru. */
export function vetSourceVersion(kinds?: VetKind[]): string {
  const versions = Object.entries(vetSource().versions)
    .filter(([kind]) => !kinds || kinds.includes(kind as VetKind))
    .map(([, version]) => version)
    .filter(Boolean)
    .sort();
  return versions.at(-1) ?? "";
}

/** Krematoriji, groblja i organizatori kremacije koji su potvrđeni izvorom. */
export function listCremation(): CremationEntry[] {
  return (cremation as CremationEntry[]).filter((entry) => entry.published);
}
