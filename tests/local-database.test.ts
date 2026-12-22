import { describe, expect, it } from "vitest";
import { databaseUrl, isLocalDatabase } from "./helpers/local-database";

/** Testovi pišu servisnim ključem, pa se smiju pokrenuti samo nad lokalnom bazom. */

describe("zaštita od pokretanja testova nad produkcijom", () => {
  it("lokalna je samo adresa ovog računala", () => {
    expect(isLocalDatabase("http://127.0.0.1:54321")).toBe(true);
    expect(isLocalDatabase("http://localhost:54321")).toBe(true);
    for (const url of ["https://projekt.supabase.co", "https://127.0.0.1.zlo.example", "https://localhost.zlo.example", "127.0.0.1", ""]) {
      expect(isLocalDatabase(url), url).toBe(false);
    }
  });

  it("okruženje ima prednost pred datotekom .env.local", () => {
    const file = '# opis\nNEXT_PUBLIC_SITE_URL=https://a.hr\nNEXT_PUBLIC_SUPABASE_URL="https://projekt.supabase.co"\n';
    expect(databaseUrl(undefined, file)).toBe("https://projekt.supabase.co");
    expect(databaseUrl("", file)).toBe("https://projekt.supabase.co");
    expect(databaseUrl("http://127.0.0.1:54321", file)).toBe("http://127.0.0.1:54321");
    expect(databaseUrl(undefined, "")).toBeNull();
  });
});
