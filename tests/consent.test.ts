import { describe, expect, it } from "vitest";
import { pageViewAllowedPath, parseConsent, trackingAllowedPath, validGaId, validPixelId } from "@/lib/consent";
import { common } from "@/messages/hr/common";

describe("Meta Pixel: privola i stranice", () => {
  it("učitava se samo na javnim informativnim stranicama", () => {
    for (const path of ["/", "/cjenik", "/primjer", "/livada", "/vodic", "/vodic/uginuo-mi-je-pas-sto-sada", "/alati/psece-godine", "/imenik/veterinari", "/izradi", "/pokazi-ljubimca", "/pokazi-ljubimca/objavi?utm_source=fb", "/cjenik?utm_source=fb"]) {
      expect(trackingAllowedPath(path), path).toBe(true);
    }
  });

  it("nikad na spomenima, poveznicama s ključem, nacrtima, računu, plaćanju ni tragovima", () => {
    for (const path of [
      "/spomen/medo-a1b2c3",
      "/s/tajni-kljuc",
      "/izradi/0b5c-uuid/pregled",
      "/moji-ljubimci",
      "/prijava",
      "/prijava/lozinka",
      "/auth/potvrda",
      "/naplata/odustanak",
      "/admin",
      "/livada/trag/4",
      "/livada/potvrda",
      "/obitelj/novak",
      "/pozivnica/abc",
      "/poklon/abc",
      "/gesta/abc",
      "/pokazi-ljubimca/povuci?kljuc=tajna",
      "/pokazi-ljubimca/moja?kljuc=tajna",
      "/pokazi-ljubimca/12",
    ]) {
      expect(trackingAllowedPath(path), path).toBe(false);
    }
  });

  it("stranica zahvale nakon plaćanja prima samo kupnju (odluka vlasnika 15. 12. 2026.)", () => {
    expect(trackingAllowedPath("/naplata/uspjeh")).toBe(true);
    expect(trackingAllowedPath("/naplata/uspjeh?n=abc")).toBe(true);
    expect(trackingAllowedPath("/popust?utm_source=facebook")).toBe(true);
    expect(trackingAllowedPath("/naplata/odustanak")).toBe(false);
    // Skripte se učitaju zbog kupnje, ali pregled stranice (s oznakom narudžbe u adresi) ne ide.
    for (const path of ["/naplata/uspjeh", "/naplata/uspjeh/", "/naplata/uspjeh?n=abc"]) {
      expect(pageViewAllowedPath(path), path).toBe(false);
    }
    for (const path of ["/", "/cjenik?utm_source=fb", "/vodic/uginuo-mi-je-pas-sto-sada", "/popust"]) {
      expect(pageViewAllowedPath(path), path).toBe(true);
    }
    expect(pageViewAllowedPath("/spomen/medo-a1b2c3")).toBe(false);
  });

  it("bez valjane privole nema Pixela", () => {
    expect(parseConsent("granted")).toBe("granted");
    expect(parseConsent("denied")).toBe("denied");
    expect(parseConsent("1")).toBeNull();
    expect(parseConsent(null)).toBeNull();
  });

  it("ID Pixela mora biti broj", () => {
    expect(validPixelId("123456789012345")).toBe("123456789012345");
    expect(validPixelId("")).toBeNull();
    expect(validPixelId(undefined)).toBeNull();
    expect(validPixelId("abc<script>")).toBeNull();
  });

  it("prihvaća samo ispravan GA4 ID mjerenja", () => {
    expect(validGaId("G-ABC123XYZ9")).toBe("G-ABC123XYZ9");
    expect(validGaId(" g-abc123xyz9 ")).toBe("G-ABC123XYZ9");
    expect(validGaId("UA-12345-1")).toBeNull();
    expect(validGaId("")).toBeNull();
    expect(validGaId(undefined)).toBeNull();
    expect(validGaId("G-<script>")).toBeNull();
  });
});

describe("obavijest o kolačićima", () => {
  const { title, body, more, accept, deny } = common.cookieNotice;
  const all = `${title} ${body}`;

  it("i ukratko kaže svrhu, tko dobiva podatke, da je potreban pristanak, e-mail i iznimku za spomene", () => {
    expect(all).toMatch(/kolačić/);
    expect(all).toMatch(/posjete/);
    expect(all).toMatch(/oglase/);
    expect(all).toMatch(/Google/);
    expect(all).toMatch(/Meta/);
    expect(all).toMatch(/samo ako prihvatiš/);
    expect(all).toMatch(/šifriranu e-mail adresu/);
    expect(all).toMatch(/[Nn]ikad sa spomena/);
  });

  it("ostaje kratka: na mobitelu ne smije prekriti gumbe i polja", () => {
    expect(all.length).toBeLessThanOrEqual(175);
    for (const label of [more, accept, deny]) {
      expect(label.length).toBeGreaterThan(0);
      expect(label.length).toBeLessThanOrEqual(18);
    }
  });
});
