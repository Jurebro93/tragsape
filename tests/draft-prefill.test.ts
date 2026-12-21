import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { readAttribution } from "@/lib/attribution";
import { draftPrefillHash, readDraftPrefill } from "@/lib/draft-prefill";

describe("ime i vrsta iza znaka # na /izradi", () => {
  it("čita ime, vrstu i izvor", () => {
    expect(readDraftPrefill("#ime=%C5%BDu%C4%87o&vrsta=pas&izvor=livada")).toEqual({
      name: "Žućo",
      species: "pas",
      source: "livada",
    });
  });

  it("ime s razmakom, znakom & i znakom = ostaje cijelo", () => {
    const hash = draftPrefillHash({ name: "Mrvica & Bubi = 2", species: "macka", source: "livada" });
    expect(hash.startsWith("#ime=")).toBe(true);
    expect(readDraftPrefill(hash)).toEqual({ name: "Mrvica & Bubi = 2", species: "macka", source: "livada" });
  });

  it("nepoznata vrsta i neispravan izvor se odbacuju, ime ostaje", () => {
    expect(readDraftPrefill("#ime=Medo&vrsta=zmaj&izvor=<script>")).toEqual({ name: "Medo", species: "", source: "" });
  });

  it("ime se skraćuje na 60 znakova i čisti od upravljačkih znakova", () => {
    const result = readDraftPrefill(`#ime=${encodeURIComponent(`  Me\ndo ${"a".repeat(100)}`)}`);
    expect(result?.name.startsWith("Me do a")).toBe(true);
    expect(result?.name.length).toBe(60);
  });

  it("prazan, tuđi ili pokvaren dio adrese ne daje ništa", () => {
    expect(readDraftPrefill("")).toBeNull();
    expect(readDraftPrefill("#")).toBeNull();
    expect(readDraftPrefill("#knjiga")).toBeNull();
    expect(readDraftPrefill("#ime=%E0%A4%A")).toBeNull();
    expect(readDraftPrefill(`#ime=${"a".repeat(700)}`)).toBeNull();
  });

  it("poveznica bez podataka nema znak #", () => {
    expect(draftPrefillHash({})).toBe("");
    expect(draftPrefillHash({ name: "  ", source: "Nije Dobro" })).toBe("");
  });

  it("izvor iz adrese ulazi u atribuciju kao polje iz, a ime nikad", () => {
    const prefill = readDraftPrefill("#ime=Medo&vrsta=pas&izvor=livada");
    const form = new FormData();
    form.set("name", prefill?.name ?? "");
    form.set("species", prefill?.species ?? "");
    form.set("iz", prefill?.source ?? "");
    expect(readAttribution(form)).toEqual({ iz: "livada" });
  });
});

describe("prvi korak izrade", () => {
  const form = readFileSync("src/components/wizard/pet-basics-form.tsx", "utf8");
  const page = readFileSync("src/app/izradi/page.tsx", "utf8");

  it("ime ljubimca ne čita se iz upita adrese", () => {
    expect(form).not.toMatch(/URLSearchParams|searchParams/);
    expect(form).toMatch(/readDraftPrefill\(takePrivateHash\(\)\)/);
  });

  it("nakon čitanja se dio iza # uklanja iz adrese, da ga mjerenje ne vidi", () => {
    // Uklanja ga zajednički modul, koji zove i mjerenje (tests/private-hash.test.ts).
    expect(readFileSync("src/components/consent/private-hash.ts", "utf8")).toMatch(/replaceState/);
  });

  it("upozorenje o pregledniku nije na početku izrade", () => {
    expect(page).not.toMatch(/InAppBrowserNote/);
  });
});
