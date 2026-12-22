import { describe, expect, it } from "vitest";
import { sameSiteUrl, withNextPath } from "@/lib/site-path";
import { safeNextPath } from "@/server/auth";

/** Adresa nakon prijave dolazi iz poveznice (`dalje`), pa ne smije moći odvesti na tuđu stranicu. */

describe("povratak nakon prijave", () => {
  it("odbija sve što preglednik razriješi u tuđu domenu", () => {
    for (const value of [
      "/\t/zlo.example/x",
      "/\n/zlo.example/x",
      "/\r\n/zlo.example",
      "//zlo.example",
      "/\\zlo.example",
      "/.//zlo.example",
      "/a/..//zlo.example",
      "https://zlo.example/",
      "zlo.example",
      "",
      null,
      undefined,
    ]) {
      expect(safeNextPath(value), JSON.stringify(value)).toBe("/moji-ljubimci");
      expect(sameSiteUrl(value, "https://tragsape.com"), JSON.stringify(value)).toBeNull();
    }
  });

  it("vlastitu putanju čuva s upitom i oznakom mjesta na stranici", () => {
    expect(safeNextPath("/izradi/1/pregled?kod=TRAG-ABC123")).toBe("/izradi/1/pregled?kod=TRAG-ABC123");
    expect(safeNextPath("/moji-ljubimci/racun#lozinka")).toBe("/moji-ljubimci/racun#lozinka");
    expect(safeNextPath("/poklon/abc")).toBe("/poklon/abc");
  });

  it("poveznice između oblika prijave prenose odredište", () => {
    expect(withNextPath("/prijava/lozinka", "/poklon/abc?x=1")).toBe("/prijava/lozinka?dalje=%2Fpoklon%2Fabc%3Fx%3D1");
    expect(withNextPath("/prijava/nova-lozinka", "")).toBe("/prijava/nova-lozinka");
  });
});
