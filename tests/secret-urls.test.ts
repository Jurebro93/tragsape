import { NextRequest } from "next/server";
import { getPathMatch } from "next/dist/shared/lib/router/utils/path-match";
import { describe, expect, it } from "vitest";
import config from "../next.config";
import { proxy } from "@/proxy";

/** Zaglavlja koja Next pošalje za adresu: pravila idu redom, a zadnje podudaranje istog zaglavlja pobjeđuje. */
async function headerFor(url: string, key: string): Promise<string | undefined> {
  const { pathname, searchParams } = new URL(url, "https://tragsape.com");
  let value: string | undefined;
  for (const rule of (await config.headers?.()) ?? []) {
    const queryMatches = (rule.has ?? []).every((item) => item.type === "query" && searchParams.has(item.key));
    if (queryMatches && getPathMatch(rule.source, { strict: true, removeUnnamedParams: true })(pathname)) {
      value = rule.headers.find((header) => header.key === key)?.value ?? value;
    }
  }
  return value;
}

describe("adrese koje nose tajnu", () => {
  it("s takve stranice preglednik ne šalje adresu dalje", async () => {
    for (const url of [
      `/s/${"a".repeat(32)}`,
      `/poklon/${"a".repeat(24)}`,
      `/pozivnica/${"a".repeat(48)}`,
      "/auth/potvrda?token_hash=tajna&type=email",
      `/prijava?dalje=%2Fpoklon%2F${"a".repeat(24)}`,
      `/prijava/lozinka?dalje=%2Fpozivnica%2F${"a".repeat(48)}`,
      "/prijava/nova-lozinka?dalje=%2F",
      "/livada/potvrda?t=tajna",
      "/livada/moj",
      "/livada/podsjetnik-odjava?t=tajna",
      "/newsletter/potvrda?t=tajna",
      "/newsletter/odjava?t=tajna",
      "/pokazi-ljubimca/povuci?kljuc=tajna",
      "/pokazi-ljubimca/moja?kljuc=tajna",
      "/pokazi-ljubimca/moja/slika?kljuc=tajna",
      "/gesta?m=1&k=tajna",
      "/izradi/1/pregled?kod=TRAG-30",
    ]) {
      expect(await headerFor(url, "Referrer-Policy"), url).toBe("no-referrer");
      // Ostala zaštitna zaglavlja i dalje vrijede.
      expect(await headerFor(url, "X-Frame-Options"), url).toBe("SAMEORIGIN");
    }
  });

  it("javne stranice ostaju na uobičajenom pravilu", async () => {
    for (const url of ["/livada", "/livada/trag/12", "/pokazi-ljubimca", "/pokazi-ljubimca/12", "/pokazi-ljubimca/objavi", "/poklon", "/spomen/medo", "/vodic/clanak", "/gesta?m=1", "/izradi/1/pregled"]) {
      expect(await headerFor(url, "Referrer-Policy"), url).toBe("strict-origin-when-cross-origin");
    }
  });
});

describe("obrazac poslan prije učitavanja skripti sa stranice bez referrera", () => {
  const post = (headers: Record<string, string>, method = "POST") =>
    proxy(new NextRequest("http://127.0.0.1:3000/poklon/x", { method, headers: { host: "tragsape.com", ...headers } }));
  /** Zaglavlje koje proxy prosljeđuje aplikaciji, ili null kad ga ne mijenja. */
  const forwarded = async (headers: Record<string, string>, method?: string) =>
    (await post(headers, method)).headers.get("x-middleware-request-origin");

  it("„Origin: null” s vlastite stranice postaje vlastita adresa, pa Next akciju ne odbija", async () => {
    const origin = await forwarded({ origin: "null", "sec-fetch-site": "same-origin" });
    expect(new URL(origin as string).host).toBe("tragsape.com");
  });

  it("zahtjev s tuđe stranice ostaje kakav je i Next ga odbija", async () => {
    for (const site of ["cross-site", "same-site", "none", ""]) {
      expect(await forwarded({ origin: "null", "sec-fetch-site": site }), site).toBeNull();
    }
    expect(await forwarded({ origin: "null" })).toBeNull();
    expect(await forwarded({ origin: "https://tudja-stranica.test", "sec-fetch-site": "same-origin" })).toBeNull();
    expect(await forwarded({ origin: "null", "sec-fetch-site": "same-origin" }, "GET")).toBeNull();
  });
});
