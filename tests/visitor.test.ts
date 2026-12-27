import { afterEach, describe, expect, it, vi } from "vitest";

// Modul uvozi i klijente baze; ovdje se ispituje samo čista logika adrese i sažetka.
vi.mock("@/server/supabase/admin", () => ({ createAdminClient: vi.fn() }));
vi.mock("@/server/supabase/session", () => ({ createSessionClient: vi.fn() }));

import { createAdminClient } from "@/server/supabase/admin";
import { clientIp, dailyIpHash, dailyVisitorHash, RATE_LIMIT_FAILURE_TAG, withinRateLimit } from "@/server/public/visitor";

function request(headers: Record<string, string>): Request {
  return new Request("http://localhost/api/poruke", { method: "POST", headers });
}

afterEach(() => {
  delete process.env.CLIENT_IP_HEADER;
});

describe("adresa posjetitelja", () => {
  it("bez postavke uzima prvu adresu iz x-forwarded-for", () => {
    expect(clientIp(request({ "x-forwarded-for": "203.0.113.7, 10.0.0.1" }))).toBe("203.0.113.7");
  });

  it("uz CLIENT_IP_HEADER vjeruje tom zaglavlju, a ne podmetnutom x-forwarded-for", () => {
    process.env.CLIENT_IP_HEADER = "CF-Connecting-IP";
    const spoofed = request({ "x-forwarded-for": "198.51.100.99, 203.0.113.7", "cf-connecting-ip": "203.0.113.7" });
    expect(clientIp(spoofed)).toBe("203.0.113.7");
  });

  it("pada natrag na x-forwarded-for kad postavljeno zaglavlje ne stigne", () => {
    process.env.CLIENT_IP_HEADER = "cf-connecting-ip";
    expect(clientIp(request({ "x-forwarded-for": "203.0.113.7" }))).toBe("203.0.113.7");
  });

  it("bez ijednog zaglavlja ne baca grešku", () => {
    expect(clientIp(request({}))).toBe("nepoznato");
  });
});

describe("sažetak posjetitelja", () => {
  process.env.HASH_SECRET ??= "testna-tajna-za-sazetke";
  const visitor = { "x-forwarded-for": "203.0.113.7", "user-agent": "Preglednik/1.0" };

  it("ne sadrži adresu i isti je unutar dana", () => {
    const noon = new Date("2026-11-25T11:00:00Z");
    const evening = new Date("2026-11-25T20:00:00Z");
    const hash = dailyIpHash(request(visitor), noon);
    expect(hash).not.toContain("203.0.113.7");
    expect(hash).toMatch(/^[0-9a-f]{40}$/);
    expect(dailyIpHash(request(visitor), evening)).toBe(hash);
  });

  it("uz IPv6 posjetitelj je mreža /64, a IPv4 ima isti sažetak i kad stigne zapisan kao IPv6", () => {
    const now = new Date("2026-11-25T11:00:00Z");
    for (const hash of [dailyIpHash, dailyVisitorHash]) {
      const of = (ip: string) => hash(request({ "x-forwarded-for": ip }), now);
      const home = of("2001:db8:1:2::1");
      for (const ip of ["2001:db8:1:2::3", "2001:DB8:1:2:abcd:1:2:3", "2001:0db8:0001:0002:0000:0000:0000:0009", "2001:db8:1:2::192.0.2.1"]) {
        expect(of(ip), ip).toBe(home);
      }
      for (const ip of ["2001:db8:1:3::1", "2001:db8::1:2:0:0:1", "::1", "fe80::1%eth0"]) {
        expect(of(ip), ip).not.toBe(home);
      }
      expect(of("::ffff:203.0.113.7")).toBe(of("203.0.113.7"));
      expect(of("::ffff:cb00:7107")).toBe(of("203.0.113.7"));
      expect(of("::ffff:203.0.113.8")).not.toBe(of("203.0.113.7"));
    }
  });

  it("mijenja se u ponoć po zagrebačkom vremenu", () => {
    // 22:30 UTC je 23:30 u Zagrebu (zimsko vrijeme), 23:30 UTC je već sutra.
    const before = dailyVisitorHash(request(visitor), new Date("2026-11-25T22:30:00Z"));
    const after = dailyVisitorHash(request(visitor), new Date("2026-11-25T23:30:00Z"));
    expect(after).not.toBe(before);
  });

  it("podmetnuti x-forwarded-for ne mijenja sažetak kad je postavljeno pouzdano zaglavlje", () => {
    process.env.CLIENT_IP_HEADER = "cf-connecting-ip";
    const now = new Date("2026-11-25T11:00:00Z");
    const honest = dailyIpHash(request({ "x-forwarded-for": "203.0.113.7", "cf-connecting-ip": "203.0.113.7" }), now);
    const spoofed = dailyIpHash(request({ "x-forwarded-for": "192.0.2.50, 203.0.113.7", "cf-connecting-ip": "203.0.113.7" }), now);
    expect(spoofed).toBe(honest);
  });
});

describe("ograničenje učestalosti", () => {
  const rpc = vi.fn();

  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  function mockRpc(result: unknown) {
    rpc.mockReset();
    rpc.mockResolvedValue(result);
    vi.mocked(createAdminClient).mockReturnValue({ rpc } as never);
  }

  it("vraća odluku baze kad brojač radi", async () => {
    mockRpc({ data: true, error: null });
    expect(await withinRateLimit("poruke:abc", 3600, 6)).toBe(true);
    mockRpc({ data: false, error: null });
    expect(await withinRateLimit("poruke:abc", 3600, 6)).toBe(false);
  });

  it("kad brojač zakaže, zahtjev namjerno prolazi, ali kvar ide u zapis poslužitelja s oznakom", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-21T10:00:00Z"));
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    mockRpc({ data: null, error: { message: "connection refused" } });

    expect(await withinRateLimit("poruke:tajni-sazetak", 3600, 6)).toBe(true);
    expect(log).toHaveBeenCalledTimes(1);
    const line = String(log.mock.calls[0][0]);
    expect(line).toContain(RATE_LIMIT_FAILURE_TAG);
    expect(line).toContain("poruke");
    expect(line).toContain("connection refused");
    // Sažetak posjetitelja iz ključa ne ide u zapis.
    expect(line).not.toContain("tajni-sazetak");

    // Unutar iste minute ne zatrpava zapis, ali i dalje propušta.
    expect(await withinRateLimit("svijece:x", 3600, 6)).toBe(true);
    expect(log).toHaveBeenCalledTimes(1);

    // Nakon minute javlja se ponovno, s brojem zahtjeva koji su prošli neprovjereni.
    vi.setSystemTime(new Date("2026-12-21T10:01:30Z"));
    expect(await withinRateLimit("svijece:x", 3600, 6)).toBe(true);
    expect(log).toHaveBeenCalledTimes(2);
    expect(String(log.mock.calls[1][0])).toContain("2");
  });

  it("i bačena greška (npr. nema ključa) se zapisuje i propušta", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-21T12:00:00Z"));
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.mocked(createAdminClient).mockImplementation(() => {
      throw new Error("nema ključa");
    });
    expect(await withinRateLimit("brojac:/izradi:x", 3600, 20)).toBe(true);
    expect(String(log.mock.calls[0][0])).toContain("nema ključa");
  });
});
