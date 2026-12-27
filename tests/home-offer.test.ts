import { describe, expect, it } from "vitest";
import { newsletterPopupExcluded, popupDelay, popupWouldInterrupt } from "@/components/newsletter/popup-paths";
import { EXAMPLE_FREE_PARTS, EXAMPLE_PAID_PARTS, exampleMemorial, examplePaidParts } from "@/lib/example-memorials";
import { EXAMPLE_PETS } from "@/lib/examples";
import { presentForTier } from "@/lib/memorial";
import { THEMES } from "@/lib/themes";
import { marketing } from "@/messages/hr/marketing";
import { start } from "@/messages/hr/start";
import { wizard } from "@/messages/hr/wizard";

/**
 * Naslovnica, primjer i skočni prozor: gdje se prijava na newsletter ne nudi i što je na primjeru
 * označeno kao dio Memorijala.
 */

describe("skočni prozor za newsletter", () => {
  it("ne nudi se na naslovnici, Livadi, primjeru i cjeniku", () => {
    for (const path of ["/", "/livada", "/livada/trag/12", "/primjer", "/primjer/mrvica", "/cjenik"]) {
      expect(newsletterPopupExcluded(path)).toBe(true);
    }
  });

  it("ne nudi se na spomenima, izradi, računu, prijavi i plaćanju", () => {
    for (const path of ["/spomen/medo", "/izradi", "/izradi/abc/pregled", "/moji-ljubimci", "/prijava", "/naplata/uspjeh", "/poklon", "/gesta", "/obitelj/horvat", "/admin/clanci", "/newsletter", "/popust", "/pokazi-ljubimca", "/pokazi-ljubimca/12", "/pokazi-ljubimca/objavi", "/pokazi-ljubimca/moja", "/pokazi-ljubimca/povuci"]) {
      expect(newsletterPopupExcluded(path)).toBe(true);
    }
  });

  it("i dalje se nudi u Vodiču, alatima i imeniku", () => {
    for (const path of ["/vodic", "/vodic/kako-prepoznati-bol", "/alati/psece-godine", "/imenik/krematoriji", "/donacije"]) {
      expect(newsletterPopupExcluded(path)).toBe(false);
    }
  });

  it("sličan početak adrese nije izuzet", () => {
    expect(newsletterPopupExcluded("/cjenik-usluga")).toBe(false);
    expect(newsletterPopupExcluded("/livadarstvo")).toBe(false);
  });

  type Page = Parameters<typeof popupWouldInterrupt>[0];
  /** Najmanja zamjena za stranicu: koji selektori nešto nađu i što je u fokusu. */
  const page = ({ open = "", focus = "", overflow = "" }: { open?: string; focus?: string; overflow?: string }) =>
    ({
      querySelector: (selector: string) => (open !== "" && selector.split(", ").includes(open) ? {} : null),
      activeElement: focus === "" ? null : { matches: (selector: string) => selector.split(", ").includes(focus) },
      body: { style: { overflow } },
    }) as unknown as Page;

  it("ne prekida onoga tko nešto ispunjava", () => {
    expect(popupWouldInterrupt(page({}))).toBe(false);
    expect(popupWouldInterrupt(page({ focus: "button" }))).toBe(false);
    // Izvorni <dialog> otvoren sa showModal() nema atribut aria-modal.
    expect(popupWouldInterrupt(page({ open: "dialog[open]" }))).toBe(true);
    expect(popupWouldInterrupt(page({ open: '[aria-modal="true"]' }))).toBe(true);
    expect(popupWouldInterrupt(page({ overflow: "hidden" }))).toBe(true);
    for (const focus of ["input", "textarea", "select"]) {
      expect(popupWouldInterrupt(page({ focus })), focus).toBe(true);
    }
  });

  it("zbraja vrijeme na dopuštenim stranicama, ali ne iskače čim se stranica otvori", () => {
    expect(popupDelay(0)).toBe(30_000);
    expect(popupDelay(12_000)).toBe(18_000);
    expect(popupDelay(60_000)).toBe(5_000);
  });
});

describe("oznake „dio Memorijala” na primjeru", () => {
  it("označeno je samo ono što primjer stvarno prikazuje", () => {
    const medo = exampleMemorial("medo");
    expect(examplePaidParts(medo)).toEqual(["character", "story", "timeline", "letters", "theme"]);
    for (const pet of EXAMPLE_PETS) {
      const parts = examplePaidParts(exampleMemorial(pet.key));
      expect(parts.length).toBeGreaterThan(0);
      expect(parts.every((part) => EXAMPLE_PAID_PARTS.includes(part))).toBe(true);
    }
  });

  it("što je označeno kao plaćeno, besplatni spomen stvarno ne prikazuje", () => {
    for (const pet of EXAMPLE_PETS) {
      const view = exampleMemorial(pet.key);
      const asFree = presentForTier({ ...view, memorial: { ...view.memorial, tier: "free" } });
      // Bez priče, osobina, crte, pisama i galerije; „tema" ostaje jer se za besplatni spomen bira zadana.
      expect(examplePaidParts(asFree)).toEqual(["theme"]);
      // Posveta i knjiga sjećanja ostaju i u besplatnom spomenu.
      expect(asFree.memorial.dedication).toBe(view.memorial.dedication);
      expect(asFree.guestbook).toEqual(view.guestbook);
    }
  });

  it("svaka oznaka ima tekst", () => {
    for (const part of EXAMPLE_PAID_PARTS) {
      expect(marketing.example.paid[part]).not.toBe("");
    }
    for (const part of EXAMPLE_FREE_PARTS) {
      expect(marketing.example.free[part]).not.toBe("");
    }
  });
});

describe("tekstovi naslovnice", () => {
  it("ne nose iznos Memorijala: cijena dolazi samo s poslužitelja", () => {
    expect(JSON.stringify(marketing.home.plans.memorial)).not.toMatch(/\d+\s*€/);
    expect(JSON.stringify(marketing.example)).not.toMatch(/\d+\s*€/);
    expect(marketing.home.plans.more.repeat).toContain("{pct}");
  });

  it("odmah kažu za koga je, da treba e-mail i da besplatni spomen vide svi", () => {
    const { plans } = marketing.home;
    expect(start.home.intro).toContain("za ljubimca kojeg više nema");
    expect(start.home.note).toMatch(/^Besplatno/);
    for (const text of [wizard.pet.intro, start.named.intro, start.known.intro]) expect(text).toMatch(/e-mail upisuješ tek pri objavi/i);
    expect(plans.free.note).toContain("Uvijek javan");
    expect(marketing.pricing.tiers.free.note).toBe(plans.free.note);
  });

  it("besplatni spomen svugdje ima do 2 fotografije, a Memorijal do 50", () => {
    for (const items of [marketing.home.plans.free.tiles, marketing.pricing.tiers.free.features]) {
      expect(items).toContain("Do 2 fotografije");
    }
    for (const items of [marketing.home.plans.memorial.tiles, marketing.pricing.tiers.memorial.features]) {
      expect(items).toContain("Do 50 fotografija");
    }
  });

  it("broj izgleda stranice na cjeniku prati stvarne teme", () => {
    expect(THEMES).toHaveLength(3);
    expect(marketing.pricing.tiers.memorial.features).toContain("Tri izgleda stranice");
  });

  it("ništa se ne obećava zauvijek", () => {
    expect(JSON.stringify(marketing)).not.toMatch(/zauvijek/i);
  });
});
