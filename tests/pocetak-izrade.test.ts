import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { examplePet } from "@/lib/examples";
import { chosenSpecies, isCommonSpecies, SPECIES, SPECIES_KEYS } from "@/lib/species";
import { petBasicsSchema } from "@/lib/validation";
import { common } from "@/messages/hr/common";
import { start } from "@/messages/hr/start";
import { wizard } from "@/messages/hr/wizard";

/** Redizajn naslovnice i početka izrade (odluka vlasnika 27. 12. 2026.). */

const source = (path: string) => readFileSync(`src/${path}`, "utf8");

describe("vrsta u jednom dodiru", () => {
  it("četiri česte vrste su gumbi, a sve ostale su iza „drugo”", () => {
    expect(SPECIES_KEYS.filter(isCommonSpecies)).toEqual(["pas", "macka", "kunic", "ptica"]);
    expect(SPECIES.filter((item) => !isCommonSpecies(item.key)).map((item) => item.key)).toEqual(["zamorac", "hrcak", "kornjaca", "konj", "tvor", "riba", "drugo"]);
  });

  it("popis ostalih vrsta vrijedi samo uz „drugo”", () => {
    expect(chosenSpecies("drugo", "zamorac")).toBe("zamorac");
    expect(chosenSpecies("drugo", "")).toBe("drugo");
    expect(chosenSpecies("pas", "zamorac")).toBe("pas");
    expect(chosenSpecies("", "zamorac")).toBe("");
  });

  it("izmišljena vrsta i dalje ne prolazi provjeru na poslužitelju", () => {
    const basics = { name: "Medo", breed: "", sex: "" };
    expect(petBasicsSchema.safeParse({ ...basics, species: chosenSpecies("drugo", "zmaj") }).success).toBe(false);
    expect(petBasicsSchema.safeParse({ ...basics, species: chosenSpecies("drugo", "zamorac") }).success).toBe(true);
    expect(source("app/izradi/actions.ts")).toContain('chosenSpecies(String(formData.get("species") ?? "")');
  });
});

describe("ime s naslovnice", () => {
  it("putuje iza znaka #, a polje nema naziv, pa ni obrazac bez skripte ne stavi ime u adresu", () => {
    const home = source("components/start/home-start.tsx");
    expect(home).toContain("draftPrefillHash({ name: typed })");
    const input = home.slice(home.indexOf("<input"), home.indexOf("/>", home.indexOf("<input")));
    expect(input).not.toMatch(/\sname=/);
    expect(home).not.toMatch(/\?ime=|localStorage|sessionStorage|cookie/);
  });

  it("naslov je isti na naslovnici i na početku izrade", () => {
    expect(start.home.heading).toBe(wizard.pet.heading);
  });
});

describe("primjer uz pitanje", () => {
  const preview = source("components/start/start-preview.tsx");

  it("izmišljeni ljubimac nosi oznaku primjera, a slike postoje", () => {
    expect(start.preview.example).toMatch(/^Primjer/);
    expect(preview).toContain("{t.example}");
    expect(preview).toContain(`examplePet("${examplePet("medo").key}")`);
    for (const [path] of preview.matchAll(/\/primjeri\/[\w/-]+\.webp/g)) expect(existsSync(`public${path}`), path).toBe(true);
  });
});

describe("glavni izbornik", () => {
  it("vodi i na stranicu za slanje fotografija", () => {
    const chrome = source("components/site-chrome.tsx");
    const main = chrome.slice(chrome.indexOf("const mainLinks"), chrome.indexOf("] as const"));
    expect(main).toContain('{ href: "/pokazi-ljubimca", label: common.nav.petPhoto }');
    expect(common.nav.petPhoto).toBe("Pokaži ljubimca");
  });
});
