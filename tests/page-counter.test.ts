import { beforeEach, describe, expect, it, vi } from "vitest";

/** Brojač otvaranja: samo dopuštene stranice, bez podataka o posjetitelju, bez internih računa. */

const mocks = vi.hoisted(() => ({
  getViewer: vi.fn(),
  withinRateLimit: vi.fn(),
  isAdmin: vi.fn(),
  count: vi.fn(),
}));

vi.mock("@/server/auth", () => ({ getViewer: mocks.getViewer }));
vi.mock("@/server/public/visitor", () => ({ withinRateLimit: mocks.withinRateLimit, dailyIpHash: () => "sazetak" }));
vi.mock("@/server/supabase/session", () => ({ createSessionClient: async () => ({ rpc: mocks.isAdmin }) }));
vi.mock("@/server/supabase/admin", () => ({ createAdminClient: () => ({ rpc: mocks.count }) }));

import { POST } from "@/app/api/brojac/route";
import { COUNTED_PAGES } from "@/lib/counted-pages";

function beacon(body: unknown): Request {
  return new Request("http://localhost/api/brojac", {
    method: "POST",
    headers: { "content-type": "application/json", cookie: "sesija=tajna", "user-agent": "Preglednik/1.0" },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.getViewer.mockResolvedValue(null);
  mocks.withinRateLimit.mockResolvedValue(true);
  mocks.isAdmin.mockResolvedValue({ data: false, error: null });
  mocks.count.mockResolvedValue({ error: null });
});

describe("brojač otvaranja stranica", () => {
  it("broji naslovnicu, izradu, Livadu i stranice ponude", async () => {
    expect([...COUNTED_PAGES].sort()).toEqual(["/", "/cjenik", "/izradi", "/livada", "/poklon", "/popust", "/primjer"]);
    for (const page of COUNTED_PAGES) {
      expect((await POST(beacon({ page }))).status).toBe(204);
    }
    expect(mocks.count.mock.calls.map((call) => call[1].p_page)).toEqual([...COUNTED_PAGES]);
  });

  it("u bazu ide samo naziv stranice, ništa o posjetitelju", async () => {
    await POST(beacon({ page: "/cjenik", ime: "Medo", email: "netko@primjer.hr" }));
    expect(mocks.count.mock.calls).toEqual([["count_page_view", { p_page: "/cjenik" }]]);
  });

  it("ostale adrese, upiti u adresi i neispravno tijelo se ne broje", async () => {
    for (const body of [{ page: "/admin" }, { page: "/spomen/medo" }, { page: "/cjenik?ime=Medo" }, { page: 7 }, {}, "nije json"]) {
      expect((await POST(beacon(body))).status).toBe(204);
    }
    expect(mocks.count).not.toHaveBeenCalled();
    expect(mocks.withinRateLimit).not.toHaveBeenCalled();
  });

  it("iznad ograničenja po sažetku adrese se ne broji", async () => {
    mocks.withinRateLimit.mockResolvedValue(false);
    await POST(beacon({ page: "/cjenik" }));
    expect(mocks.withinRateLimit).toHaveBeenCalledWith("brojac:/cjenik:sazetak", 3600, 20);
    expect(mocks.count).not.toHaveBeenCalled();
  });

  it("otvaranje prijavljenog admina se ne broji", async () => {
    mocks.getViewer.mockResolvedValue({ id: "admin", email: "admin@primjer.hr", isAnonymous: false });
    mocks.isAdmin.mockResolvedValue({ data: true, error: null });
    await POST(beacon({ page: "/cjenik" }));
    expect(mocks.count).not.toHaveBeenCalled();
  });

  it("prijavljeni korisnik koji nije admin i anonimna sesija se broje", async () => {
    mocks.getViewer.mockResolvedValue({ id: "korisnik", email: "netko@primjer.hr", isAnonymous: false });
    await POST(beacon({ page: "/poklon" }));
    mocks.getViewer.mockResolvedValue({ id: "anoniman", email: null, isAnonymous: true });
    await POST(beacon({ page: "/poklon" }));
    expect(mocks.count).toHaveBeenCalledTimes(2);
    // Anonimnu sesiju se ne pita je li admin.
    expect(mocks.isAdmin).toHaveBeenCalledTimes(1);
  });

  it("kvar provjere sesije ne ruši brojač: otvaranje se broji", async () => {
    mocks.getViewer.mockRejectedValue(new Error("sesija"));
    expect((await POST(beacon({ page: "/" }))).status).toBe(204);
    expect(mocks.count).toHaveBeenCalledTimes(1);
  });
});

describe("brojke ponude koje se još ne šalju", () => {
  it("nula za stavku koja se ne šalje nije izmjerena nula", async () => {
    const { isOfferCountMeasured } = await import("@/lib/counted-pages");
    const { OFFER_COUNTS_NOT_SENT } = await import("@/lib/counted-pages");
    // Naslovnica, /popust i kartica Memorijala sada šalju brojku, pa je i nula izmjerena nula.
    for (const key of ["/", "/popust", "memorial_card_opened", "/cjenik"]) {
      expect([key, isOfferCountMeasured(key, 0)]).toEqual([key, !OFFER_COUNTS_NOT_SENT.includes(key)]);
    }
    expect(isOfferCountMeasured("/", 0)).toBe(true);
    // Brojka veća od nule prikazuje se uvijek.
    expect(isOfferCountMeasured("nepoznato", 3)).toBe(true);
  });

  it("popis odgovara stanju koda: stavka s popisa nema slanje, ostale stranice ponude ga imaju", async () => {
    const { readFileSync, readdirSync, statSync } = await import("node:fs");
    const { join } = await import("node:path");
    const { OFFER_COUNTS_NOT_SENT } = await import("@/lib/counted-pages");
    const files: string[] = [];
    const walk = (dir: string) => {
      for (const name of readdirSync(dir)) {
        const path = join(dir, name);
        if (statSync(path).isDirectory()) walk(path);
        else if (/\.tsx?$/.test(name) && !name.endsWith("database.types.ts")) files.push(path);
      }
    };
    walk(join(process.cwd(), "src/app"));
    walk(join(process.cwd(), "src/components"));
    const source = files.map((path) => readFileSync(path, "utf8")).join("\n");
    const sent = (key: string) =>
      key.startsWith("/") ? source.includes(`<PageBeacon page="${key}"`) : source.includes(`"${key}"`);
    for (const key of ["/", "/primjer", "/cjenik", "/poklon", "/popust", "memorial_card_opened"]) {
      expect([key, sent(key)]).toEqual([key, !OFFER_COUNTS_NOT_SENT.includes(key)]);
    }
  });
});
