import { readdirSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Nazivi u tekstovima sučelja (odluka vlasnika 25. 12. 2026.): „cvijet”, „Livada sjećanja”,
 * „besplatni spomen” i plaćeni „Memorijal”. Stara imena smiju ostati samo u kodu, adresama,
 * ključevima, u imenu Trag šape i u sloganu.
 */

const DIR = resolve(process.cwd(), "src/messages/hr");

/** Svi tekstovi jedne datoteke poruka, s putanjom ključa radi jasne poruke u grešci. */
function texts(value: unknown, path: string): Array<[string, string]> {
  if (typeof value === "string") {
    return [[path, value]];
  }
  if (value === null || typeof value !== "object") {
    return [];
  }
  return Object.entries(value).flatMap(([key, item]) => texts(item, `${path}.${key}`));
}

const OLD_NAMES: Array<[string, RegExp]> = [
  // Dopušteno: „Trag šape”, „Trag koji ostaje” i ključevi poput „trag-sape-privola”.
  ["trag umjesto cvijet", /(?<![\p{L}-])trag(?:a|u|om|ovi|ova|ovima|ove)?(?![\p{L}-])(?! šape| koji ostaje)/iu],
  ["Velika livada", /(?<!\p{L})velik\p{L}* livad/iu],
  ["osnovni spomen", /(?<!\p{L})osnovn\p{L}* spomen/iu],
  ["Memorijal malim slovom", /(?<!\p{L})memorijal/u],
];

/** Rečenice u kojima se korisniku pripisuje rod („Uključio si ili uključila…”, „Budi prvi…”). */
const GENDERED = /(?<!\p{L})\p{L}+(?:o|la) si ili |(?<!\p{L})budi prv[ia](?!\p{L})/iu;

describe("nazivi u tekstovima sučelja", () => {
  for (const file of readdirSync(DIR).filter((name) => name.endsWith(".ts"))) {
    it(file, async () => {
      const all = texts(await import(resolve(DIR, file)), file);
      expect(all.length).toBeGreaterThan(0);
      const found = all.flatMap(([path, text]) =>
        OLD_NAMES.filter(([, pattern]) => pattern.test(text)).map(([name]) => `${path}: ${name}: ${text.slice(0, 90)}`),
      );
      expect(found).toEqual([]);
      expect(all.filter(([, text]) => GENDERED.test(text))).toEqual([]);
    });
  }

  it("provjera prepoznaje stara imena, a ime servisa propušta", () => {
    const hits = (text: string) => OLD_NAMES.filter(([, pattern]) => pattern.test(text)).map(([name]) => name);
    expect(hits("Ostavi trag na Velikoj livadi")).toEqual(["trag umjesto cvijet", "Velika livada"]);
    expect(hits("Osnovni spomen i plaćeni memorijal")).toEqual(["osnovni spomen", "Memorijal malim slovom"]);
    expect(hits("Trag šape. Trag koji ostaje. Na Tragu šape traži „trag-sape-privola”.")).toEqual([]);
    expect([GENDERED.test("Uključio si ili uključila podsjetnik."), GENDERED.test("Budi prvi koji će pisati."), GENDERED.test("Prva može biti tvoja.")]).toEqual([true, true, false]);
  });
});
