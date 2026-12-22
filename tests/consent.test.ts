import { describe, expect, it } from "vitest";
import { pageViewAllowedPath, parseConsent, trackingAllowedPath, validGaId, validPixelId } from "@/lib/consent";

describe("Meta Pixel: privola i stranice", () => {
  it("učitava se samo na javnim informativnim stranicama", () => {
    for (const path of ["/", "/cjenik", "/primjer", "/livada", "/vodic", "/vodic/uginuo-mi-je-pas-sto-sada", "/alati/psece-godine", "/imenik/veterinari", "/izradi", "/cjenik?utm_source=fb"]) {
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
