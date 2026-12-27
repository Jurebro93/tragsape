import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { dropPrivateHash, stashPrivateHash, takePrivateHash, trackedPageLocation } from "@/components/consent/private-hash";
import { readDraftPrefill } from "@/lib/draft-prefill";
import { memorialStartHref, parseClaimHash } from "@/lib/meadow";

/** Najmanji lažni `window`: adresa i `history.replaceState`, kao u pregledniku. */
function fakeWindow(href: string) {
  const location = new URL(href);
  const replaced: string[] = [];
  const win = {
    location,
    history: {
      state: null,
      replaceState(_state: unknown, _title: string, url: string) {
        replaced.push(url);
        const next = new URL(url, location.origin);
        location.pathname = next.pathname;
        location.search = next.search;
        location.hash = next.hash;
      },
    },
  };
  vi.stubGlobal("window", win);
  return { location, replaced };
}

describe("ime ljubimca iza znaka # ne ide mjerenju", () => {
  beforeEach(() => {
    // Ostatak iz prethodnog testa: čitanje na drugoj stranici prazni zapamćeno.
    fakeWindow("https://tragsape.test/");
    takePrivateHash();
  });
  afterEach(() => vi.unstubAllGlobals());

  it("adresa za GA4 nema dio iza #, a poveznica s Livade ga nakon toga nema ni u adresi", () => {
    const { location, replaced } = fakeWindow(`https://tragsape.test${memorialStartHref("Medo", "pas")}`);
    expect(location.href).toContain("Medo");
    const sent = trackedPageLocation();
    expect(sent).toBe("https://tragsape.test/izradi?iz=livada&utm_source=livada&utm_medium=trag&utm_campaign=spomen");
    expect(sent).not.toContain("Medo");
    expect(location.hash).toBe("");
    expect(location.href).not.toContain("Medo");
    expect(replaced).toHaveLength(1);
  });

  it("mjerenje prije obrasca: obrazac i dalje dobije ime, i to samo jednom", () => {
    fakeWindow("https://tragsape.test/izradi?iz=livada#ime=%C5%BDu%C4%87o&vrsta=pas&izvor=livada");
    stashPrivateHash();
    expect(readDraftPrefill(takePrivateHash())).toEqual({ name: "Žućo", species: "pas", source: "livada" });
    expect(takePrivateHash()).toBe("");
  });

  it("događaj prije slanja makne ime iz adrese, a ono se ne vrati u obrazac za sljedećeg ljubimca", () => {
    const { location } = fakeWindow("https://tragsape.test/izradi#ime=Luna");
    dropPrivateHash();
    expect(location.href).toBe("https://tragsape.test/izradi");
    expect(takePrivateHash()).toBe("");
    const track = readFileSync("src/components/consent/track-event.ts", "utf8");
    expect(track.indexOf("dropPrivateHash();")).toBeGreaterThan(0);
    expect(track.indexOf("dropPrivateHash();")).toBeLessThan(track.indexOf('window.fbq?.("init"'));
  });

  it("i router sazna za čistu adresu, da staru ne vrati pri osvježavanju", () => {
    vi.useFakeTimers();
    const { location, replaced } = fakeWindow("https://tragsape.test/izradi?utm_source=fb#ime=Luna");
    const states: unknown[] = [];
    const history = window.history as unknown as { state: unknown; replaceState: (state: unknown, title: string, url: string) => void };
    history.state = { __NA: true, tree: 1 };
    const original = history.replaceState;
    history.replaceState = (state, title, url) => {
      states.push(state);
      original(state, title, url);
    };
    expect(takePrivateHash()).toBe("#ime=Luna");
    vi.runAllTimers();
    vi.useRealTimers();
    expect(states).toEqual([{ __NA: true, tree: 1 }, { tree: 1 }]);
    expect(replaced.at(-1)).toBe("/izradi?utm_source=fb");
    expect(location.hash).toBe("");
  });

  it("obrazac prije mjerenja: adresa je već čista kad mjerenje stigne", () => {
    const { location } = fakeWindow("https://tragsape.test/izradi#ime=Medo&vrsta=pas");
    expect(takePrivateHash()).toBe("#ime=Medo&vrsta=pas");
    expect(location.hash).toBe("");
    expect(trackedPageLocation()).toBe("https://tragsape.test/izradi");
  });

  it("zapamćeno ne prelazi na drugu stranicu", () => {
    const { location } = fakeWindow("https://tragsape.test/izradi#ime=Medo");
    stashPrivateHash();
    location.pathname = "/cjenik";
    expect(takePrivateHash()).toBe("");
    location.pathname = "/izradi";
    expect(takePrivateHash()).toBe("");
  });

  it("obična sidra na drugim stranicama ostaju u adresi, ali ne idu GA4-u", () => {
    const { location, replaced } = fakeWindow("https://tragsape.test/vodic/neki-clanak?utm_source=fb#izvori");
    expect(trackedPageLocation()).toBe("https://tragsape.test/vodic/neki-clanak?utm_source=fb");
    expect(location.hash).toBe("#izvori");
    expect(replaced).toHaveLength(0);
    expect(takePrivateHash()).toBe("");
  });

  it("poveznica za trag na Livadi: ime se miče prije mjerenja, obrazac ga dobije jednom, sidra ostaju", () => {
    const first = fakeWindow("https://tragsape.test/livada?fbclid=abc#trag&ime=Medo");
    stashPrivateHash();
    expect(first.location.href).toBe("https://tragsape.test/livada?fbclid=abc");
    expect(parseClaimHash(takePrivateHash())).toEqual({ name: "Medo" });
    expect(takePrivateHash()).toBe("");

    const second = fakeWindow("https://tragsape.test/livada#ime=Rex");
    expect(trackedPageLocation()).toBe("https://tragsape.test/livada");
    expect(second.location.hash).toBe("");
    expect(parseClaimHash(takePrivateHash())).toEqual({ name: "Rex" });

    const anchor = fakeWindow("https://tragsape.test/livada#spomeni-title");
    stashPrivateHash();
    expect(anchor.location.hash).toBe("#spomeni-title");
    expect(anchor.replaced).toHaveLength(0);
    expect(takePrivateHash()).toBe("");
  });

  it("GA4 i Pixel ne čitaju adresu sami i miču dio iza # prije učitavanja i slanja", () => {
    const ga = readFileSync("src/components/consent/google-analytics.tsx", "utf8");
    expect(ga).not.toContain("location.href");
    expect(ga).toContain("page_location: pageLocation");
    expect(ga.indexOf("trackedPageLocation()")).toBeGreaterThan(0);
    expect(ga.indexOf("trackedPageLocation()")).toBeLessThan(ga.indexOf("loadGtag(GA_ID)"));

    const pixel = readFileSync("src/components/consent/meta-pixel.tsx", "utf8");
    expect(pixel).not.toContain("location.href");
    expect(pixel).toContain("fbq.disablePushState = true");
    expect(pixel.indexOf("stashPrivateHash();")).toBeGreaterThan(0);
    expect(pixel.indexOf("stashPrivateHash();")).toBeLessThan(pixel.indexOf("loadPixel(PIXEL_ID)"));

    const form = readFileSync("src/components/start/start-form.tsx", "utf8");
    expect(form).not.toContain("location.hash");
    expect(form).toContain("readDraftPrefill(takePrivateHash())");
  });
});
