import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Client } from "./helpers/supabase";

/**
 * Ruta /api/svijece nad lokalnom bazom: jedna svijeća po posjetitelju, danu i spomenu; nejavan
 * spomen ne otkriva ni broj svijeća; neispravan unos i ograničenje učestalosti.
 */

const session: { client: Client | null } = { client: null };
const mocks = vi.hoisted(() => ({ revalidateTag: vi.fn() }));

vi.mock("next/cache", () => ({ revalidateTag: mocks.revalidateTag }));
vi.mock("next/server", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/server")>()),
  connection: async () => undefined,
}));
vi.mock("@/server/supabase/session", async () => {
  const { anonClient } = await import("./helpers/supabase");
  return {
    createSessionClient: async (options: { shareKey?: string | null } = {}) =>
      session.client ?? anonClient(options.shareKey ?? undefined),
  };
});

import { GET, POST } from "@/app/api/svijece/route";
import { dailyIpHash } from "@/server/public/visitor";
import { publishedMemorial, randomIp, rateLimitCount, spendRateLimit, type TestMemorial } from "./helpers/public-routes";
import { adminClient, cleanupUsers, createDraft, createUser, type TestUser } from "./helpers/supabase";

const admin = adminClient();
let owner: TestUser;
let stranger: TestUser;
let open: TestMemorial;
let unlisted: TestMemorial;
let closed: TestMemorial;

type Visitor = { ip: string; agent: string };
const visitor = (): Visitor => ({ ip: randomIp(), agent: `Preglednik/${crypto.randomUUID().slice(0, 6)}` });

function headers(who: Visitor) {
  return { "x-forwarded-for": who.ip, "user-agent": who.agent, "content-type": "application/json" };
}

async function light(body: unknown, who: Visitor = visitor()) {
  const response = await POST(
    new Request("http://localhost/api/svijece", {
      method: "POST",
      headers: headers(who),
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
  );
  return { status: response.status, body: (await response.json()) as Record<string, unknown> };
}

async function state(query: string, who: Visitor = visitor()) {
  const response = await GET(new Request(`http://localhost/api/svijece?${query}`, { headers: headers(who) }));
  return { status: response.status, body: (await response.json()) as Record<string, unknown>, cache: response.headers.get("cache-control") };
}

async function candleRows(memorialId: string): Promise<number> {
  const { count, error } = await admin.from("candles").select("memorial_id", { count: "exact", head: true }).eq("memorial_id", memorialId);
  if (error) {
    throw new Error(error.message);
  }
  return count ?? 0;
}

beforeAll(async () => {
  process.env.HASH_SECRET ??= "testna-tajna-za-sazetke";
  owner = await createUser("svijece-vlasnik");
  stranger = await createUser("svijece-stranac");
  open = await publishedMemorial(owner, "public");
  unlisted = await publishedMemorial(owner, "unlisted");
  closed = await publishedMemorial(owner, "private");
});

beforeEach(() => {
  vi.clearAllMocks();
  session.client = null;
});

afterAll(async () => {
  await cleanupUsers();
});

describe("/api/svijece: neispravan unos", () => {
  it("odbija tijelo koje nije JSON i oznaku spomena koja nije UUID", async () => {
    expect(await light("nije json")).toEqual({ status: 400, body: { error: "invalid" } });
    expect(await light({ memorialId: "1 or 1=1" })).toEqual({ status: 400, body: { error: "invalid" } });
    expect(await light({ memorialId: 42 })).toEqual({ status: 400, body: { error: "invalid" } });
    expect((await state("m=nije-uuid")).status).toBe(400);
    expect((await state("")).status).toBe(400);
  });

  it("nepostojeći spomen i nacrt daju 404", async () => {
    expect((await light({ memorialId: crypto.randomUUID() })).status).toBe(404);
    const draft = await createDraft(owner.client, "Nacrt");
    expect((await light({ memorialId: draft })).status).toBe(404);
    expect((await state(`m=${draft}`)).status).toBe(404);
    session.client = owner.client;
    expect((await light({ memorialId: draft })).status).toBe(404);
    expect(await candleRows(draft)).toBe(0);
  });
});

describe("/api/svijece: jedna svijeća po posjetitelju i danu", () => {
  it("prva svijeća se broji, druga istog posjetitelja ne; drugi posjetitelj pali svoju", async () => {
    const first = visitor();
    expect(await state(`m=${open.id}`, first)).toMatchObject({ status: 200, body: { total: 0, today: 0, lit: false } });
    expect(await light({ memorialId: open.id }, first)).toEqual({ status: 200, body: { total: 1, today: 1, lit: true } });
    expect(mocks.revalidateTag).toHaveBeenCalledWith(`memorial:${open.id}`, "max");
    expect(await light({ memorialId: open.id }, first)).toEqual({ status: 200, body: { total: 1, today: 1, lit: true } });
    expect(await candleRows(open.id)).toBe(1);

    const second = visitor();
    expect((await state(`m=${open.id}`, second)).body).toEqual({ total: 1, today: 1, lit: false });
    expect((await light({ memorialId: open.id }, second)).body).toEqual({ total: 2, today: 2, lit: true });
    // Stanje je osobno (je li posjetitelj danas zapalio svoju), pa ne smije u dijeljenu predmemoriju.
    expect((await state(`m=${open.id}`, first)).cache).toBe("private, no-store");
  });

  it("u bazu ide samo sažetak posjetitelja, bez adrese i bez oznake preglednika", async () => {
    const { data } = await admin.from("candles").select("visitor_hash").eq("memorial_id", open.id);
    expect(data?.length).toBeGreaterThan(0);
    for (const row of data ?? []) {
      expect(row.visitor_hash).toMatch(/^[0-9a-f]{40}$/);
    }
  });
});

describe("/api/svijece: privatnost", () => {
  it("„samo s poveznicom”: bez ključa ni broj ni svijeća, s ključem oboje", async () => {
    expect(await state(`m=${unlisted.id}`)).toMatchObject({ status: 404, body: { error: "not_found" } });
    expect(await light({ memorialId: unlisted.id })).toEqual({ status: 404, body: { error: "not_found" } });
    expect((await state(`m=${unlisted.id}&k=${"0".repeat(32)}`)).status).toBe(404);
    expect((await light({ memorialId: unlisted.id, shareKey: "0".repeat(32) })).status).toBe(404);
    expect(await candleRows(unlisted.id)).toBe(0);

    const who = visitor();
    expect((await light({ memorialId: unlisted.id, shareKey: unlisted.shareKey }, who)).body).toEqual({ total: 1, today: 1, lit: true });
    expect((await state(`m=${unlisted.id}&k=${unlisted.shareKey}`, who)).body).toEqual({ total: 1, today: 1, lit: true });
  });

  it("privatni spomen: posjetitelj i tuđi račun ne saznaju ništa, ni uz ključ; vlasnik smije", async () => {
    expect((await state(`m=${closed.id}`)).status).toBe(404);
    expect((await state(`m=${closed.id}&k=${closed.shareKey}`)).status).toBe(404);
    expect((await light({ memorialId: closed.id, shareKey: closed.shareKey })).status).toBe(404);
    session.client = stranger.client;
    expect((await state(`m=${closed.id}`)).status).toBe(404);
    expect((await light({ memorialId: closed.id })).status).toBe(404);
    expect(await candleRows(closed.id)).toBe(0);

    session.client = owner.client;
    expect((await light({ memorialId: closed.id })).body).toMatchObject({ total: 1, lit: true });
  });

  it("povučen spomen više ne prima svijeće niti pokazuje broj", async () => {
    const withdrawn = await publishedMemorial(owner, "public", "Povučen");
    expect((await light({ memorialId: withdrawn.id })).status).toBe(200);
    expect((await owner.client.rpc("unpublish_memorial", { p_id: withdrawn.id })).error).toBeNull();
    expect((await state(`m=${withdrawn.id}`)).status).toBe(404);
    expect((await light({ memorialId: withdrawn.id })).status).toBe(404);
    expect(await candleRows(withdrawn.id)).toBe(1);
  });
});

describe("/api/svijece: ograničenje učestalosti", () => {
  it("šezdeset prva svijeća s iste adrese u satu dobiva 429 i ne pali se", async () => {
    const memorial = await publishedMemorial(owner, "public", "Ograničen");
    const who = visitor();
    const key = `svijece:${dailyIpHash(new Request("http://localhost/", { headers: headers(who) }))}`;
    await spendRateLimit(key, 60);
    expect(await light({ memorialId: memorial.id }, who)).toEqual({ status: 429, body: { error: "rate" } });
    expect(await candleRows(memorial.id)).toBe(0);
    expect((await light({ memorialId: memorial.id })).status).toBe(200);
  });

  it("neispravan unos ne troši ograničenje, a čitanje stanja ga ne dira", async () => {
    const who = visitor();
    const key = `svijece:${dailyIpHash(new Request("http://localhost/", { headers: headers(who) }))}`;
    await light({ memorialId: "krivo" }, who);
    await state(`m=${open.id}`, who);
    expect(await rateLimitCount(key)).toBe(0);
  });
});
