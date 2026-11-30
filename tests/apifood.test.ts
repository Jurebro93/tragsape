import { describe, expect, it } from "vitest";
import { APIFOOD, apifoodRecipe, dailyGrams, maxWeight, packEconomics } from "@/lib/apifood";

describe("kalkulator Apifood", () => {
  const vital = apifoodRecipe("vital")!;
  const puppy = apifoodRecipe("puppy")!;

  it("na rubovima retka daje točno Apipetove brojke", () => {
    // Rub retka je i početak sljedećeg, pa obje tablice daju istu brojku.
    expect(dailyGrams(vital, 5)).toBe(85);
    expect(dailyGrams(vital, 10)).toBe(145);
    expect(dailyGrams(vital, 20)).toBe(240);
    expect(dailyGrams(vital, 1)).toBe(25);
  });

  it("unutar retka računa razmjerno, iznad tablice po g/kg", () => {
    expect(dailyGrams(vital, 15)).toBe(Math.round(145 + 0.5 * 95));
    expect(dailyGrams(vital, 70)).toBe(630);
  });

  it("za štence nema količine iznad 40 kg ni ispod 1 kg", () => {
    expect(maxWeight(puppy)).toBe(40);
    expect(dailyGrams(puppy, 41)).toBeNull();
    expect(dailyGrams(puppy, 0.5)).toBeNull();
  });

  it("trajanje i cijena po danu", () => {
    expect(packEconomics({ grams: 3000, euro: 29 }, 150)).toEqual({ days: 20, perDay: 1.45 });
  });

  it("svaka receptura ima sliku, poveznicu na apipet.eu i barem jedno pakiranje", () => {
    for (const recipe of APIFOOD) {
      expect(recipe.image).toMatch(/^\/clanci-slike\/apifood\/.+\.webp$/);
      expect(recipe.url).toMatch(/^https:\/\/www\.apipet\.eu\/products\//);
      expect(recipe.packs.length).toBeGreaterThan(0);
    }
  });
});
