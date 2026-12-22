import { afterAll, describe, expect, it } from "vitest";
import { rateLimitCount } from "./helpers/public-routes";
import { adminClient, anonClient, cleanupUsers, createUser } from "./helpers/supabase";

/**
 * `release_rate_limit` vraća jedan pokušaj u tekućem prozoru brojača učestalosti. Koristi ga samo
 * poslužitelj, kad zahtjev nije izvršen iz razloga na koji posjetitelj ne utječe.
 */

const admin = adminClient();
const key = () => `test-vrati:${crypto.randomUUID()}`;

async function spend(k: string, times: number, max = 3): Promise<boolean[]> {
  const results: boolean[] = [];
  for (let i = 0; i < times; i += 1) {
    const { data, error } = await admin.rpc("check_rate_limit", { p_key: k, p_window_seconds: 3600, p_max: max });
    expect(error).toBeNull();
    results.push(data === true);
  }
  return results;
}

async function release(k: string, windowSeconds = 3600) {
  const { error } = await admin.rpc("release_rate_limit", { p_key: k, p_window_seconds: windowSeconds });
  expect(error).toBeNull();
}

afterAll(async () => {
  await admin.from("rate_limits").delete().like("key", "test-vrati:%");
  await cleanupUsers();
});

describe("vraćanje pokušaja u brojaču učestalosti", () => {
  it("smanji brojač za jedan, pa vraćeni pokušaj opet stoji na raspolaganju", async () => {
    const k = key();
    expect(await spend(k, 3)).toEqual([true, true, true]);
    await release(k);
    expect(await rateLimitCount(k)).toBe(2);
    expect(await spend(k, 2)).toEqual([true, false]);
  });

  it("ne ide ispod nule i ne stvara red za nepoznat ključ", async () => {
    const k = key();
    await release(k);
    expect(await rateLimitCount(k)).toBe(0);
    await spend(k, 1);
    await release(k);
    await release(k);
    expect(await rateLimitCount(k)).toBe(0);
    // Nakon suvišnih vraćanja ograničenje je i dalje točno tri pokušaja, ne više.
    expect(await spend(k, 4)).toEqual([true, true, true, false]);
  });

  it("dira samo zadani ključ i samo prozor iste duljine", async () => {
    const k = key();
    const other = key();
    await spend(k, 2);
    await spend(other, 2);
    await release(k);
    expect(await rateLimitCount(k)).toBe(1);
    expect(await rateLimitCount(other)).toBe(2);
  });

  it("posjetitelj i prijavljeni korisnik je ne mogu pozvati", async () => {
    const k = key();
    await spend(k, 3);
    const visitor = await anonClient().rpc("release_rate_limit", { p_key: k, p_window_seconds: 3600 });
    expect(visitor.error).not.toBeNull();
    const user = await createUser("vrati");
    const signedIn = await user.client.rpc("release_rate_limit", { p_key: k, p_window_seconds: 3600 });
    expect(signedIn.error).not.toBeNull();
    expect(await rateLimitCount(k)).toBe(3);
  });
});
