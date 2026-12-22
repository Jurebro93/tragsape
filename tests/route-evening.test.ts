import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Ruta /api/sat-svijeca nad lokalnom bazom: Sat svijeća prikazuje samo javne spomene, a zapisi u predmemoriji
 * nose oznaku `livada`, koju osvježava svaka promjena vidljivosti, skrivanje, povlačenje i brisanje spomena.
 */

const mocks = vi.hoisted(() => ({ cacheTag: vi.fn() }));

vi.mock("next/cache", () => ({ cacheTag: mocks.cacheTag, cacheLife: vi.fn(), revalidateTag: vi.fn() }));
vi.mock("next/server", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/server")>()),
  connection: async () => undefined,
}));

import { GET } from "@/app/api/sat-svijeca/route";
import { zagrebDay, zagrebDayStart } from "@/lib/time";
import { getCandleSummary } from "@/server/meadow";
import { getEveningCandles } from "@/server/memorials/livada";
import { publishedMemorial, type TestMemorial } from "./helpers/public-routes";
import { adminClient, cleanupUsers, createUser, type TestUser } from "./helpers/supabase";

const HOUR = 60 * 60 * 1000;
const admin = adminClient();
let owner: TestUser;
let memorial: TestMemorial;
// Večer daleko od stvarnih svijeća, da broj ne ovisi o drugim testovima i podacima u lokalnoj bazi.
const evening = new Date(zagrebDayStart(new Date("2031-05-10T10:00:00Z")).getTime() + 18 * HOUR);
const midnight = new Date(evening.getTime() + 6 * HOUR);

async function light(id: string, at: Date) {
  const { error } = await admin
    .from("candles")
    .insert({ memorial_id: id, visitor_hash: crypto.randomUUID().replace(/-/g, "").padEnd(40, "0"), day: zagrebDay(at), created_at: at.toISOString() });
  if (error) {
    throw new Error(error.message);
  }
}

beforeAll(async () => {
  owner = await createUser("sat-vlasnik");
  memorial = await publishedMemorial(owner, "public", "Večernji");
  const paid = await admin.from("memorials").update({ tier: "memorial" }).eq("id", memorial.id);
  expect(paid.error).toBeNull();
  await light(memorial.id, new Date(evening.getTime() + HOUR));
  await light(memorial.id, new Date(evening.getTime() + 2 * HOUR));
});

beforeEach(() => {
  mocks.cacheTag.mockClear();
});

afterAll(async () => {
  vi.useRealTimers();
  await cleanupUsers();
});

describe("Sat svijeća", () => {
  it("popis i sažetak nose oznaku predmemorije `livada`", async () => {
    await getEveningCandles(evening.toISOString());
    expect(mocks.cacheTag.mock.calls.flat()).toContain("livada");
    mocks.cacheTag.mockClear();
    await getCandleSummary(evening.toISOString(), midnight.toISOString());
    expect(mocks.cacheTag.mock.calls.flat()).toContain("livada");
  });

  it("večerašnji zbroj dolazi iz sažetka cijele večeri, a spomen koji više nije javan nestaje iz odgovora", async () => {
    // Lažni sat vrijedi samo za čitanje: vlasnikova sesija bi u 2031. godini istekla.
    const read = async () => {
      vi.useFakeTimers({ now: new Date(evening.getTime() + 3 * HOUR), toFake: ["Date"] });
      const body = await (await GET()).json();
      vi.useRealTimers();
      return body;
    };
    const before = await read();
    expect(before).toMatchObject({ since: evening.toISOString(), total: 2, pets: 1 });
    expect(before.memorials).toEqual([expect.objectContaining({ slug: memorial.slug, name: "Večernji", candles: 2 })]);

    const changed = await owner.client.rpc("set_memorial_visibility", { p_id: memorial.id, p_visibility: "private" });
    expect(changed.error).toBeNull();
    const after = await read();
    expect(after).toMatchObject({ total: 0, pets: 0, memorials: [] });
    expect(JSON.stringify(after)).not.toContain(memorial.slug);
  });
});
