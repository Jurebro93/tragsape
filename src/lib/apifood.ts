/**
 * Apifood (Apipet): recepture, analitički sastojci, pakiranja i Apipetove tablice dnevne količine,
 * prepisani s apipet.eu 30. 11. 2026. (izvori su u člancima o Apifoodu). Za kalkulator u članku.
 * Čista logika bez I/O.
 */

export type FeedingRow = { fromKg: number; toKg: number; minG: number; maxG: number };

export type ApifoodRecipe = {
  key: "vital" | "sensitive" | "hypoallergic" | "prime" | "puppy";
  name: string;
  meat: string;
  forWhom: string;
  image: string;
  url: string;
  protein: number;
  fat: number;
  fiber: number;
  /** Pakiranja s redovnom cijenom 30. 11. 2026.; MINI su manje granule za male pse. */
  packs: Array<{ label: string; grams: number; euro: number; url: string }>;
  table: FeedingRow[];
  /** Iznad zadnjeg retka tablice Apipet navodi grame po kilogramu mase; null znači da tablica tu završava. */
  perKgAbove: number | null;
};

const SHOP = "https://www.apipet.eu/products";

const TABLE_VITAL: FeedingRow[] = [
  { fromKg: 1, toKg: 5, minG: 25, maxG: 85 },
  { fromKg: 5, toKg: 10, minG: 85, maxG: 145 },
  { fromKg: 10, toKg: 20, minG: 145, maxG: 240 },
  { fromKg: 20, toKg: 40, minG: 240, maxG: 410 },
  { fromKg: 40, toKg: 65, minG: 410, maxG: 585 },
];
const TABLE_SENSITIVE: FeedingRow[] = [
  { fromKg: 1, toKg: 5, minG: 25, maxG: 85 },
  { fromKg: 5, toKg: 10, minG: 85, maxG: 145 },
  { fromKg: 10, toKg: 20, minG: 145, maxG: 240 },
  { fromKg: 20, toKg: 40, minG: 240, maxG: 405 },
  { fromKg: 40, toKg: 65, minG: 405, maxG: 550 },
];
const TABLE_HYPO_PRIME: FeedingRow[] = [
  { fromKg: 1, toKg: 5, minG: 20, maxG: 60 },
  { fromKg: 5, toKg: 10, minG: 60, maxG: 120 },
  { fromKg: 10, toKg: 20, minG: 120, maxG: 240 },
  { fromKg: 20, toKg: 40, minG: 240, maxG: 480 },
  { fromKg: 40, toKg: 65, minG: 480, maxG: 780 },
];
const TABLE_PUPPY: FeedingRow[] = [
  { fromKg: 1, toKg: 5, minG: 25, maxG: 125 },
  { fromKg: 5, toKg: 10, minG: 125, maxG: 250 },
  { fromKg: 10, toKg: 20, minG: 250, maxG: 500 },
  { fromKg: 20, toKg: 40, minG: 500, maxG: 1000 },
];

export const APIFOOD: ApifoodRecipe[] = [
  {
    key: "vital",
    name: "Vital Puretina",
    meat: "puretina 32 %",
    forWhom: "odrasli psi, hrana bogata bjelančevinama",
    image: "/clanci-slike/apifood/vital.webp",
    url: `${SHOP}/apifood-vital-puretina`,
    protein: 26,
    fat: 12,
    fiber: 3.5,
    packs: [
      { label: "3 kg", grams: 3000, euro: 29, url: `${SHOP}/apifood-vital-puretina` },
      { label: "12 kg", grams: 12000, euro: 90, url: `${SHOP}/apifood-vital-puretina` },
    ],
    table: TABLE_VITAL,
    perKgAbove: 9,
  },
  {
    key: "sensitive",
    name: "Sensitive Losos",
    meat: "losos 30 %",
    forWhom: "psi osjetljive probave, kože i dlake",
    image: "/clanci-slike/apifood/sensitive.webp",
    url: `${SHOP}/apifood-sensitive-losos`,
    protein: 26,
    fat: 10,
    fiber: 4,
    packs: [
      { label: "1,5 kg MINI", grams: 1500, euro: 19, url: `${SHOP}/apifood-sensitive-losos-mini` },
      { label: "3 kg", grams: 3000, euro: 34, url: `${SHOP}/apifood-sensitive-losos` },
      { label: "12 kg", grams: 12000, euro: 105, url: `${SHOP}/apifood-sensitive-losos` },
    ],
    table: TABLE_SENSITIVE,
    perKgAbove: 8.5,
  },
  {
    key: "hypoallergic",
    name: "Hypoallergic Janjetina",
    meat: "sušena janjetina",
    forWhom: "psi s intolerancijama i ponavljajućim alergijskim tegobama",
    image: "/clanci-slike/apifood/hypoallergic.webp",
    url: `${SHOP}/apifood-hypoallergic-janjetina`,
    protein: 25,
    fat: 10,
    fiber: 3.3,
    packs: [
      { label: "1,5 kg MINI", grams: 1500, euro: 19.5, url: `${SHOP}/apifood-hypoallergic-janjetina-mini` },
      { label: "3 kg", grams: 3000, euro: 38, url: `${SHOP}/apifood-hypoallergic-janjetina` },
      { label: "12 kg", grams: 12000, euro: 115, url: `${SHOP}/apifood-hypoallergic-janjetina` },
    ],
    table: TABLE_HYPO_PRIME,
    perKgAbove: 8.5,
  },
  {
    key: "prime",
    name: "Prime Patka",
    meat: "78 % svježe patke",
    forWhom: "aktivni odrasli psi i izbirljivci",
    image: "/clanci-slike/apifood/prime.webp",
    url: `${SHOP}/apifood-prime-patka`,
    protein: 28.6,
    fat: 17.4,
    fiber: 2,
    packs: [
      { label: "3 kg", grams: 3000, euro: 39, url: `${SHOP}/apifood-prime-patka` },
      { label: "12 kg", grams: 12000, euro: 125, url: `${SHOP}/apifood-prime-patka` },
    ],
    table: TABLE_HYPO_PRIME,
    perKgAbove: 8.5,
  },
  {
    key: "puppy",
    name: "Puppy Iberico Svinjetina",
    meat: "Iberico svinjetina 28 %",
    forWhom: "štenci u rastu",
    image: "/clanci-slike/apifood/puppy.webp",
    url: `${SHOP}/apifood-puppy-iberico-svinjetina`,
    protein: 28,
    fat: 12.2,
    fiber: 3.7,
    packs: [
      { label: "1,5 kg MINI", grams: 1500, euro: 23, url: `${SHOP}/apifood-puppy-iberico-svinjetina-mini` },
      { label: "3 kg", grams: 3000, euro: 42, url: `${SHOP}/apifood-puppy-iberico-svinjetina` },
    ],
    table: TABLE_PUPPY,
    perKgAbove: null,
  },
];

export const APIFOOD_PRICES_ON = "2026-11-30";

export function apifoodRecipe(key: string): ApifoodRecipe | undefined {
  return APIFOOD.find((recipe) => recipe.key === key);
}

/** Najveća masa za koju tablica daje količinu (iznad nje bez podatka). */
export function maxWeight(recipe: ApifoodRecipe): number {
  return recipe.perKgAbove === null ? recipe.table[recipe.table.length - 1].toKg : 90;
}

/**
 * Dnevna količina u gramima za zadanu masu. Unutar retka tablice računa se razmjerno između
 * najmanje i najveće količine tog retka; iznad zadnjeg retka po Apipetovu omjeru g/kg.
 * Vraća null kad tablica za tu masu nema podatak.
 */
export function dailyGrams(recipe: ApifoodRecipe, weightKg: number): number | null {
  if (!Number.isFinite(weightKg) || weightKg < recipe.table[0].fromKg) {
    return null;
  }
  const row = recipe.table.find((item) => weightKg >= item.fromKg && weightKg <= item.toKg);
  if (row) {
    const share = (weightKg - row.fromKg) / (row.toKg - row.fromKg);
    return Math.round(row.minG + share * (row.maxG - row.minG));
  }
  if (recipe.perKgAbove !== null && weightKg > recipe.table[recipe.table.length - 1].toKg) {
    return Math.round(recipe.perKgAbove * weightKg);
  }
  return null;
}

/** Koliko dana traje pakiranje i koliko to stoji po danu. */
export function packEconomics(pack: { grams: number; euro: number }, grams: number): { days: number; perDay: number } {
  const days = Math.max(1, Math.floor(pack.grams / grams));
  return { days, perDay: Math.round((pack.euro / (pack.grams / grams)) * 100) / 100 };
}
