import { describe, expect, it } from "vitest";
import { shareImages } from "@/components/share-sheet";
import { readDraftPrefill } from "@/lib/draft-prefill";
import { DEDICATION_MAX } from "@/lib/tools/dedication";
import {
  GIFT_MESSAGE_MAX,
  cleanHandoff,
  condolenceGiftHref,
  dedicationContinueHref,
  hasHandoff,
  stashHandoff,
  takeHandoff,
} from "@/lib/tools/handoff";
import { trackingAllowedPath } from "@/lib/consent";
import { marketing } from "@/messages/hr/marketing";

/**
 * Prijenos iz alata u izradu i poklon, slike u prozoru za dijeljenje i tekstovi naslovnice.
 * Privatnost: ime ljubimca, posveta i poruka sućuti nikad nisu u upitu adrese.
 */

describe("nastavak iz alata za posvetu", () => {
  it("ime ide iza znaka #, a u upitu adrese je samo oznaka alata", () => {
    const href = dedicationContinueHref("Žućo Mali");
    const url = new URL(href, "https://primjer.test");
    expect(url.pathname).toBe("/izradi");
    expect([...url.searchParams.keys()].sort()).toEqual(["cta", "iz"]);
    expect(url.searchParams.get("iz")).toBe("alat-posveta");
    expect(decodeURIComponent(url.search)).not.toContain("Žućo");
    // /izradi je praćena stranica; dio iza # ondje čita i miče obrazac izrade.
    expect(trackingAllowedPath(url.pathname)).toBe(true);
    expect(readDraftPrefill(url.hash)?.name).toBe("Žućo Mali");
  });

  it("bez imena nema ni dijela iza #", () => {
    expect(dedicationContinueHref("  ")).toBe("/izradi?iz=alat-posveta&cta=nastavi");
  });

  it("posveta nije ni u kojem dijelu adrese", () => {
    stashHandoff("dedication", "Pamtimo kako si čekala kraj vrata.");
    const href = dedicationContinueHref("Luna");
    expect(decodeURIComponent(href)).not.toContain("Pamtimo");
    expect(takeHandoff("dedication")).toBe("Pamtimo kako si čekala kraj vrata.");
  });
});

describe("poklon iz alata za sućut", () => {
  it("adresa nosi samo oznaku alata, bez imena i poruke", () => {
    stashHandoff("giftMessage", "Jako mi je žao. Medo nedostaje i meni.");
    expect(condolenceGiftHref()).toBe("/poklon?iz=alat-sucut&cta=poklon-uz-poruku");
    expect(takeHandoff("giftMessage")).toContain("Medo");
  });
});

describe("tekst zapamćen između stranica", () => {
  it("čita se jednom i zatim zaboravlja", () => {
    stashHandoff("giftMessage", "  Mislim na tebe.  ");
    expect(hasHandoff("giftMessage")).toBe(true);
    expect(takeHandoff("giftMessage")).toBe("Mislim na tebe.");
    expect(hasHandoff("giftMessage")).toBe(false);
    expect(takeHandoff("giftMessage")).toBe("");
  });

  it("prazan tekst briše zapamćeno, a vrste se ne miješaju", () => {
    stashHandoff("dedication", "Hvala ti za sve.");
    stashHandoff("giftMessage", "Žao mi je.");
    stashHandoff("dedication", "   ");
    expect(takeHandoff("dedication")).toBe("");
    expect(takeHandoff("giftMessage")).toBe("Žao mi je.");
  });

  it("krati na duljinu polja i čisti upravljačke znakove, a novi redak ostaje", () => {
    expect(cleanHandoff("dedication", "a".repeat(DEDICATION_MAX + 50))).toHaveLength(DEDICATION_MAX);
    expect(cleanHandoff("giftMessage", "b".repeat(GIFT_MESSAGE_MAX + 50))).toHaveLength(GIFT_MESSAGE_MAX);
    expect(cleanHandoff("giftMessage", "Prvi red\nDrugi\u0000red")).toBe("Prvi red\nDrugi red");
  });
});

describe("slike u prozoru za dijeljenje", () => {
  it("javni spomen dobiva priču i objavu 4:5", () => {
    expect(shareImages("/kartica/medo-2019/story")).toEqual({
      story: "/kartica/medo-2019/story",
      post: "/kartica/medo-2019/objava",
    });
  });

  it("spomen „samo s poveznicom” (bez putanje slike) nema nijednu sliku", () => {
    expect(shareImages(undefined)).toBeNull();
    expect(shareImages("")).toBeNull();
  });

  it("objava se ne izvodi iz putanje koja nije kartica spomena", () => {
    expect(shareImages("/livada/trag/12/slika")).toEqual({ story: "/livada/trag/12/slika", post: null });
    expect(shareImages("/kartica/a/b/story")?.post).toBeNull();
    expect(shareImages("/kartica/medo/story?x=1")?.post).toBeNull();
  });
});

describe("naslovnica: poklon, geste i besplatni spomen", () => {
  const home = marketing.home;

  it("besplatni spomen svugdje obećava do 2 fotografije", () => {
    expect(home.hero.offer.free.body).toContain("Do 2 fotografije");
    expect(home.plans.free.tiles[0]).toBe("Do 2 fotografije");
    expect(marketing.pricing.tiers.free.features).toContain("Do 2 fotografije");
  });

  it("tekstovi poklona i gesta ne nose iznos: cijena dolazi samo s poslužitelja", () => {
    expect(JSON.stringify(home.gift)).not.toMatch(/\d+[,.]?\d*\s*€/);
    expect(JSON.stringify(home.gestures)).not.toMatch(/\d+[,.]?\d*\s*€/);
    expect(home.gestures.priceFrom).toContain("{price}");
  });

  it("rečenica o azilu je nepromijenjena", () => {
    expect(home.donation.shelterPending).toBe("Azil još nije odabran; do tada se svaki iznos bilježi, a zbroj je javan.");
  });
});

describe("kopiranje posvete prije nastavka u izradu", () => {
  it("javlja neuspjeh kad međuspremnika nema ili odbije zapis", async () => {
    const { copyText } = await import("@/lib/tools/copy");
    expect(await copyText(undefined, "Hvala ti za sve.")).toBe(false);
    expect(await copyText({ writeText: () => Promise.reject(new Error("NotAllowedError")) }, "Hvala ti.")).toBe(false);
    const written: string[] = [];
    const ok = await copyText({ writeText: async (text) => void written.push(text) }, "Hvala ti za sve.");
    expect(ok).toBe(true);
    expect(written).toEqual(["Hvala ti za sve."]);
  });

  it("bez uspjelog kopiranja nastavlja tek nakon upozorenja", async () => {
    const { mayContinueAfterCopy } = await import("@/lib/tools/copy");
    expect(mayContinueAfterCopy(true, false)).toBe(true);
    expect(mayContinueAfterCopy(false, false)).toBe(false);
    expect(mayContinueAfterCopy(false, true)).toBe(true);
  });

  it("tekst uz gumb ne tvrdi bezuvjetno da je posveta kopirana", async () => {
    const { tools } = await import("@/messages/hr/tools");
    expect(tools.dedication.result.continueNote).not.toContain("posvetu kopiramo");
    expect(tools.dedication.result.continueCopyFailed).toContain(tools.dedication.result.continueCta);
  });
});
