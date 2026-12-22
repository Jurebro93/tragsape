import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Client } from "./helpers/supabase";

/**
 * Ruta /api/poruke nad lokalnom bazom: tko smije pisati u knjigu sjećanja (javni spomen, „samo s
 * poveznicom” uz ključ, privatni samo član), neispravan unos, zamke za robote i ograničenje
 * učestalosti. Obavijest ide vlasniku iz pohranjenog vlasništva; e-mail se ovdje ne šalje stvarno.
 */

const session: { client: Client | null } = { client: null };
const mocks = vi.hoisted(() => ({ revalidateTag: vi.fn(), sendEmail: vi.fn() }));

vi.mock("next/cache", () => ({ revalidateTag: mocks.revalidateTag }));
vi.mock("@/server/supabase/session", async () => {
  const { anonClient } = await import("./helpers/supabase");
  return {
    createSessionClient: async (options: { shareKey?: string | null } = {}) =>
      session.client ?? anonClient(options.shareKey ?? undefined),
  };
});
vi.mock("@/server/email/send", () => ({
  renderEmail: () => ({ html: "", text: "" }),
  sendEmail: mocks.sendEmail,
}));

import { POST } from "@/app/api/poruke/route";
import { dailyIpHash } from "@/server/public/visitor";
import { publishedMemorial, randomIp, rateLimitCount, spendRateLimit, type TestMemorial } from "./helpers/public-routes";
import { adminClient, cleanupUsers, createDraft, createUser, type TestUser } from "./helpers/supabase";

const admin = adminClient();
let owner: TestUser;
let stranger: TestUser;
let open: TestMemorial;
let unlisted: TestMemorial;
let closed: TestMemorial;

function post(body: unknown, ip = randomIp()): Request {
  return new Request("http://localhost/api/poruke", {
    method: "POST",
    headers: { "x-forwarded-for": ip, "content-type": "application/json" },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}

function message(memorialId: string, extra: Record<string, unknown> = {}) {
  return { memorialId, name: "Ana", message: "Mislimo na vas.", elapsedMs: 5000, ...extra };
}

async function send(request: Request) {
  const response = await POST(request);
  return { status: response.status, body: (await response.json()) as { status?: string; error?: string; message?: string } };
}

async function entries(memorialId: string) {
  const { data, error } = await admin
    .from("guestbook_entries")
    .select("author_name, author_email, body, status, ip_hash")
    .eq("memorial_id", memorialId)
    .order("created_at");
  if (error) {
    throw new Error(error.message);
  }
  return data;
}

beforeAll(async () => {
  process.env.HASH_SECRET ??= "testna-tajna-za-sazetke";
  owner = await createUser("poruke-vlasnik");
  stranger = await createUser("poruke-stranac");
  open = await publishedMemorial(owner, "public");
  unlisted = await publishedMemorial(owner, "unlisted");
  closed = await publishedMemorial(owner, "private");
});

beforeEach(() => {
  vi.clearAllMocks();
  session.client = null;
  // Bez ključa je Turnstile isključen; .env.local ga ne smije uključiti usred testa.
  delete process.env.TURNSTILE_SECRET_KEY;
});

afterAll(async () => {
  await cleanupUsers();
});

describe("/api/poruke: neispravan unos i zamke", () => {
  it("odbija tijelo koje nije JSON i poruku bez imena, bez upisa u bazu", async () => {
    expect(await send(post("ovo nije json"))).toEqual({ status: 400, body: { error: "invalid" } });
    const missing = await send(post(message(open.id, { name: "  " })));
    expect(missing.status).toBe(400);
    expect(missing.body.error).toBe("invalid");
    expect(missing.body.message).toBeTruthy();
    expect((await send(post(message("nije-uuid")))).status).toBe(400);
    expect((await send(post(message(open.id, { message: "x".repeat(1001) })))).status).toBe(400);
    expect(await entries(open.id)).toHaveLength(0);
    expect(mocks.sendEmail).not.toHaveBeenCalled();
  });

  it("ispunjena zamka i prebrzo slanje izgledaju kao uspjeh, ali se ništa ne sprema ni ne šalje", async () => {
    expect(await send(post(message(open.id, { website: "https://spam.test" })))).toEqual({ status: 200, body: { status: "pending" } });
    expect(await send(post(message(open.id, { elapsedMs: 500 })))).toEqual({ status: 200, body: { status: "pending" } });
    expect(await entries(open.id)).toHaveLength(0);
    expect(mocks.sendEmail).not.toHaveBeenCalled();
  });

  it("uz uključen Turnstile bez tokena ne sprema poruku", async () => {
    process.env.TURNSTILE_SECRET_KEY = "testni-kljuc";
    expect(await send(post(message(open.id)))).toEqual({ status: 400, body: { error: "captcha" } });
    expect(await entries(open.id)).toHaveLength(0);
  });
});

describe("/api/poruke: prava i privatnost", () => {
  it("na javnom spomenu poruka čeka odobrenje, a obavijest ide vlasniku iz baze, ne iz zahtjeva", async () => {
    const ip = randomIp();
    const request = post(
      message(open.id, { email: "ana@test.tragsape.local", ownerId: stranger.id, ownerEmail: "napadac@test.tragsape.local", status: "approved" }),
      ip,
    );
    expect(await send(request)).toEqual({ status: 200, body: { status: "pending" } });
    const rows = await entries(open.id);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ author_name: "Ana", author_email: "ana@test.tragsape.local", body: "Mislimo na vas.", status: "pending" });
    // Sprema se samo dnevni sažetak adrese, nikad sama adresa.
    expect(rows[0].ip_hash).toMatch(/^[0-9a-f]{40}$/);
    expect(rows[0].ip_hash).not.toContain("198.51");
    expect(mocks.sendEmail).toHaveBeenCalledTimes(1);
    expect(mocks.sendEmail.mock.calls[0][0].to).toBe(owner.email);
    // Poruka na čekanju nije javna, pa se predmemorija spomena ne dira.
    expect(mocks.revalidateTag).not.toHaveBeenCalled();
    // Posjetitelj je ne vidi dok je vlasnik ne odobri.
    const { anonClient } = await import("./helpers/supabase");
    expect((await anonClient().from("guestbook_entries").select("id").eq("memorial_id", open.id)).data).toHaveLength(0);
  });

  it("otvorena knjiga objavljuje odmah i osvježava spomen; isključena ne prima poruke", async () => {
    const memorial = await publishedMemorial(owner, "public", "Otvoren");
    expect((await admin.from("memorials").update({ guestbook_mode: "open" }).eq("id", memorial.id)).error).toBeNull();
    expect(await send(post(message(memorial.id)))).toEqual({ status: 200, body: { status: "approved" } });
    expect(mocks.revalidateTag).toHaveBeenCalledWith(`memorial:${memorial.id}`, "max");
    expect((await entries(memorial.id))[0].status).toBe("approved");

    expect((await admin.from("memorials").update({ guestbook_mode: "off" }).eq("id", memorial.id)).error).toBeNull();
    expect(await send(post(message(memorial.id)))).toEqual({ status: 404, body: { error: "closed" } });
    expect(await entries(memorial.id)).toHaveLength(1);
  });

  it("nacrt i povučen spomen ne primaju poruke ni od koga", async () => {
    const draft = await createDraft(owner.client, "Nacrt");
    expect(await send(post(message(draft)))).toEqual({ status: 404, body: { error: "closed" } });
    session.client = owner.client;
    expect((await send(post(message(draft)))).status).toBe(404);
    session.client = null;

    const withdrawn = await publishedMemorial(owner, "public", "Povučen");
    expect((await owner.client.rpc("unpublish_memorial", { p_id: withdrawn.id })).error).toBeNull();
    expect((await send(post(message(withdrawn.id)))).status).toBe(404);
    expect(await entries(draft)).toHaveLength(0);
    expect(await entries(withdrawn.id)).toHaveLength(0);
    expect(mocks.sendEmail).not.toHaveBeenCalled();
  });

  it("„samo s poveznicom”: bez ključa i s krivim ključem spomen ne postoji, s ključem prima poruku", async () => {
    expect(await send(post(message(unlisted.id)))).toEqual({ status: 404, body: { error: "closed" } });
    expect((await send(post(message(unlisted.id, { shareKey: "0".repeat(32) })))).status).toBe(404);
    expect(await entries(unlisted.id)).toHaveLength(0);
    expect(mocks.sendEmail).not.toHaveBeenCalled();
    expect(await send(post(message(unlisted.id, { shareKey: unlisted.shareKey })))).toEqual({ status: 200, body: { status: "pending" } });
    expect(await entries(unlisted.id)).toHaveLength(1);
  });

  it("privatni spomen: posjetitelj i tuđi račun dobivaju 404, ni ključ ne pomaže; vlasnik smije", async () => {
    expect((await send(post(message(closed.id)))).status).toBe(404);
    expect((await send(post(message(closed.id, { shareKey: closed.shareKey })))).status).toBe(404);
    session.client = stranger.client;
    expect((await send(post(message(closed.id)))).status).toBe(404);
    expect(await entries(closed.id)).toHaveLength(0);
    expect(mocks.sendEmail).not.toHaveBeenCalled();
    session.client = owner.client;
    expect((await send(post(message(closed.id)))).status).toBe(200);
    expect(await entries(closed.id)).toHaveLength(1);
  });
});

describe("/api/poruke: ograničenje učestalosti", () => {
  it("sedma poruka s iste adrese u satu dobiva 429 i ne sprema se", async () => {
    const memorial = await publishedMemorial(owner, "public", "Ograničen");
    const ip = randomIp();
    await spendRateLimit(`poruke:${dailyIpHash(post({}, ip))}`, 6);
    expect(await send(post(message(memorial.id), ip))).toEqual({ status: 429, body: { error: "rate" } });
    expect(await entries(memorial.id)).toHaveLength(0);
    // Druga adresa i dalje smije.
    expect((await send(post(message(memorial.id)))).status).toBe(200);
  });

  it("četrdeset prva poruka na isti spomen u satu dobiva 429, s koje god adrese stigla", async () => {
    const memorial = await publishedMemorial(owner, "public", "Zatrpan");
    await spendRateLimit(`poruke-m:${memorial.id}`, 40);
    expect(await send(post(message(memorial.id)))).toEqual({ status: 429, body: { error: "rate" } });
    expect(await entries(memorial.id)).toHaveLength(0);
  });

  it("neispravan unos ne troši ograničenje", async () => {
    const ip = randomIp();
    await send(post(message(open.id, { name: "" }), ip));
    await send(post(message(open.id, { elapsedMs: 10 }), ip));
    expect(await rateLimitCount(`poruke:${dailyIpHash(post({}, ip))}`)).toBe(0);
  });
});
