import { describe, expect, it, vi } from "vitest";

/**
 * Javni popisi pri kvaru baze: supabase-js ne baca grešku nego je vraća, pa bi se prazan popis bez provjere
 * spremio u predmemoriju i Livada bi izgledala prazno i nakon što baza proradi.
 */

vi.mock("next/cache", () => ({ cacheTag: vi.fn(), cacheLife: vi.fn() }));

const broken = {
  then: (resolve: (value: unknown) => unknown) => resolve({ data: null, error: { message: "baza ne odgovara" } }),
} as Record<string, unknown>;
for (const method of ["select", "eq", "ilike", "order", "range", "maybeSingle"]) {
  broken[method] = () => broken;
}
vi.mock("@/server/supabase/anon", () => ({ createAnonClient: () => ({ from: () => broken, rpc: () => broken }) }));

import { getEveningCandles, getFamilyBySlug, listLivada, listLivadaBreeds } from "@/server/memorials/livada";

describe("javni popisi", () => {
  it("kvar baze baca grešku umjesto praznog popisa", async () => {
    await expect(listLivada(null, null, 0)).rejects.toThrow("baza ne odgovara");
    await expect(listLivadaBreeds("pas")).rejects.toThrow("baza ne odgovara");
    await expect(getEveningCandles("2031-05-10T16:00:00Z")).rejects.toThrow("baza ne odgovara");
    await expect(getFamilyBySlug("horvat")).rejects.toThrow("baza ne odgovara");
  });
});
