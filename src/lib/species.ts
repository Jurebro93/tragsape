/** Vrste koje nudimo pri izradi. Ključ se sprema u bazu, naziv se prikazuje. */
export const SPECIES = [
  { key: "pas", label: "pas" },
  { key: "macka", label: "mačka" },
  { key: "kunic", label: "kunić" },
  { key: "zamorac", label: "zamorac" },
  { key: "hrcak", label: "hrčak" },
  { key: "ptica", label: "ptica" },
  { key: "kornjaca", label: "kornjača" },
  { key: "konj", label: "konj" },
  { key: "tvor", label: "tvor" },
  { key: "riba", label: "riba" },
  { key: "drugo", label: "drugi ljubimac" },
] as const;

export type SpeciesKey = (typeof SPECIES)[number]["key"];

export const SPECIES_KEYS = SPECIES.map((item) => item.key) as [SpeciesKey, ...SpeciesKey[]];

/** Vrste koje se na početku izrade biraju jednim dodirom; ostale su iza „drugo”. */
const COMMON_SPECIES: readonly SpeciesKey[] = ["pas", "macka", "kunic", "ptica"];

/** Ključ koji nosi izbor „drugo” dok se vrsta ne odabere točnije. */
export const OTHER_SPECIES = "drugo" satisfies SpeciesKey;

export function isCommonSpecies(key: SpeciesKey): boolean {
  return COMMON_SPECIES.includes(key);
}

/** Vrsta iz obrasca: uz „drugo” vrijedi ono što je odabrano na popisu ostalih vrsta. */
export function chosenSpecies(species: string, other: string): string {
  return species === OTHER_SPECIES && other !== "" ? other : species;
}

export function speciesLabel(key: string | null): string | null {
  return SPECIES.find((item) => item.key === key)?.label ?? null;
}
