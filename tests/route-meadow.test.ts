import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Ruta /api/livada/tragovi nad lokalnom bazom: neispravan unos, zamke za robote, privola,
 * ograničenje po adresi posjetitelja i po e-mailu, te da javni popis cvjetova nikad ne nosi
 * e-mail, posvetu koja čeka odobrenje ni ključeve traga. E-mail se ovdje ne šalje stvarno.
 */

const mocks = vi.hoisted(() => ({ revalidateTag: vi.fn(), sendEmail: vi.fn() }));

vi.mock("next/cache", () => ({ revalidateTag: mocks.revalidateTag, cacheLife: vi.fn(), cacheTag: vi.fn() }));
vi.mock("@/server/email/send", () => ({
  renderEmail: (input: { button?: { url: string } }) => ({ html: "", text: input.button?.url ?? "" }),
  sendEmail: mocks.sendEmail,
}));

import { GET, POST } from "@/app/api/livada/tragovi/route";
import { MEADOW_TAG } from "@/server/meadow";
import { dailyIpHash } from "@/server/public/visitor";
import { randomIp, rateLimitCount, spendRateLimit } from "./helpers/public-routes";
import { adminClient, anonClient } from "./helpers/supabase";

const admin = adminClient();
const emails: string[] = [];

function address(): string {
  const email = `trag-${crypto.randomUUID().slice(0, 8)}@test.tragsape.local`;
  emails.push(email);
  return email;
}

function post(body: unknown, ip = randomIp()): Request {
  return new Request("http://localhost/api/livada/tragovi", {
    method: "POST",
    headers: { "x-forwarded-for": ip, "content-type": "application/json" },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}

function trail(extra: Record<string, unknown> = {}) {
  return { name: "Žućo", species: "pas", petal: "teal", email: address(), consent: true, elapsedMs: 4000, ...extra };
}

async function send(request: Request) {
  const response = await POST(request);
  return { status: response.status, body: (await response.json()) as { status?: string; error?: string; number?: number; emailed?: boolean; viewUrl?: string } };
}

async function flowersOf(email: string) {
  const { data, error } = await admin
    .from("meadow_flowers")
    .select("name, species, petal, status, number, email, email_confirmed_at, newsletter_opt_in, anniversary_opt_in, dedication, dedication_status, ip_hash, consent_text")
    .eq("email", email);
  if (error) {
    throw new Error(error.message);
  }
  return data;
}

beforeAll(() => {
  process.env.HASH_SECRET ??= "testna-tajna-za-sazetke";
});

beforeEach(() => {
  vi.clearAllMocks();
  mocks.sendEmail.mockResolvedValue(true);
});

afterAll(async () => {
  if (emails.length > 0) {
    await admin.from("meadow_flowers").delete().in("email", emails);
  }
});

describe("/api/livada/tragovi: neispravan unos", () => {
  it("svaki neispravan unos dobiva 400 s razlogom i ne ostavlja trag", async () => {
    const email = address();
    const cases: Array<[unknown, string]> = [
      ["nije json", "invalid"],
      [trail({ email, website: "https://spam.test" }), "invalid"],
      [trail({ email, elapsedMs: 200 }), "invalid"],
      [trail({ email, elapsedMs: "4000" }), "invalid"],
      [trail({ email, name: "   " }), "empty"],
      [trail({ email, name: "x".repeat(31) }), "long"],
      [trail({ email, name: "<b>Rex</b>" }), "chars"],
      [trail({ email, species: "zmaj" }), "invalid"],
      [trail({ email, petal: "crna" }), "invalid"],
      [trail({ email: "nije-adresa" }), "email"],
      [trail({ email: "" }), "email"],
      [trail({ email, consent: false }), "consent"],
      [trail({ email, consent: "true" }), "consent"],
      [trail({ email, dedication: "y".repeat(81) }), "dedicationLong"],
      [trail({ email, dedication: "pogledaj <script>" }), "dedicationChars"],
      [trail({ email, dedication: "kupi na primjer.com" }), "dedicationBlocked"],
    ];
    for (const [body, reason] of cases) {
      expect(await send(post(body)), JSON.stringify(body)).toEqual({ status: 400, body: { error: reason } });
    }
    expect(await flowersOf(email)).toHaveLength(0);
    expect(mocks.sendEmail).not.toHaveBeenCalled();
    expect(mocks.revalidateTag).not.toHaveBeenCalled();
  });

  it("neispravan unos ne troši ograničenje učestalosti", async () => {
    const ip = randomIp();
    await send(post(trail({ consent: false }), ip));
    await send(post(trail({ name: "" }), ip));
    expect(await rateLimitCount(`livada:${dailyIpHash(post({}, ip))}`)).toBe(0);
  });
});

describe("/api/livada/tragovi: novi trag", () => {
  it("trag je odmah vidljiv i ima broj; adresa je spremljena, ali nepotvrđena", async () => {
    const input = trail({ name: "  Žućo   Đurđević ", dedication: "Hvala ti na svemu.", newsletter: true, anniversary: true, status: "hidden", number: 1 });
    const result = await send(post(input));
    expect(result.status).toBe(200);
    expect(result.body.status).toBe("visible");
    expect(typeof result.body.number).toBe("number");
    // Bez posluživanja starog popisa: poveznica iz obrasca vodi ravno na novi cvijet.
    expect(mocks.revalidateTag).toHaveBeenCalledWith(MEADOW_TAG, { expire: 0 });

    const rows = await flowersOf(input.email as string);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      name: "Žućo Đurđević",
      species: "pas",
      petal: "teal",
      status: "visible",
      number: result.body.number,
      email_confirmed_at: null,
      newsletter_opt_in: true,
      anniversary_opt_in: true,
      dedication: "Hvala ti na svemu.",
      dedication_status: "pending",
    });
    expect(rows[0].ip_hash).toMatch(/^[0-9a-f]{40}$/);
    expect(rows[0].consent_text).toBeTruthy();
    // Jedna poruka, na upisanu adresu.
    expect(mocks.sendEmail).toHaveBeenCalledTimes(1);
    expect(mocks.sendEmail.mock.calls[0][0].to).toBe(input.email);
    expect(result.body.emailed).toBe(true);
    expect(result.body).not.toHaveProperty("viewUrl");
  });

  it("kad servis odbije e-mail, odgovor to kaže i nosi poveznicu na cvijet, ali nikad ključ za potvrdu adrese", async () => {
    mocks.sendEmail.mockResolvedValue(false);
    const input = trail({ newsletter: true, anniversary: true });
    const result = await send(post(input));
    expect(result.status).toBe(200);
    expect(result.body).toMatchObject({ status: "visible", emailed: false });

    const { data } = await admin.from("meadow_flowers").select("claim_token, view_key, status, email_confirmed_at").eq("email", input.email).single();
    expect(data).toMatchObject({ status: "visible", email_confirmed_at: null });
    expect(result.body.viewUrl).toMatch(/\/livada\/moj#k=[0-9a-f]{32}$/);
    expect(result.body.viewUrl?.endsWith(data?.view_key ?? "nema")).toBe(true);
    expect(JSON.stringify(result.body)).not.toContain(data?.claim_token);
  });

  it("javni popis ne nosi e-mail ni posvetu na čekanju; anonimni čitatelj ne dobiva e-mail ni ključeve", async () => {
    const input = trail({ name: "Popisan", dedication: "Posveta koja čeka odobrenje." });
    const created = await send(post(input));
    const response = await GET();
    expect(response.headers.get("cache-control")).toContain("public");
    const text = await response.text();
    const { rows } = JSON.parse(text) as { rows: unknown[][] };
    const mine = rows.find((row) => row[0] === created.body.number);
    expect(mine).toBeDefined();
    expect(mine?.[1]).toBe("Popisan");
    expect(text).not.toContain(input.email as string);
    expect(text).not.toContain("Posveta koja čeka odobrenje.");
    expect(text).not.toContain("@test.tragsape.local");

    for (const column of ["email", "claim_token", "view_key", "ip_hash", "consent_text"]) {
      const read = await anonClient().from("meadow_flowers").select(column).eq("number", created.body.number as number);
      expect(read.error, column).not.toBeNull();
    }
  });
});

describe("/api/livada/tragovi: ograničenja", () => {
  it("četvrti trag s iste e-mail adrese u 24 sata dobiva 429, i s druge mreže i uz drukčija slova", async () => {
    const email = address();
    for (let index = 0; index < 3; index += 1) {
      expect((await send(post(trail({ email })))).status).toBe(200);
    }
    expect(await send(post(trail({ email: email.toUpperCase() })))).toEqual({ status: 429, body: { error: "limit" } });
    expect(await flowersOf(email)).toHaveLength(3);
    expect(mocks.sendEmail).toHaveBeenCalledTimes(3);
  });

  it("sedmi trag s iste adrese posjetitelja u satu dobiva 429 i ne upisuje se", async () => {
    const ip = randomIp();
    await spendRateLimit(`livada:${dailyIpHash(post({}, ip))}`, 6);
    const input = trail();
    expect(await send(post(input, ip))).toEqual({ status: 429, body: { error: "rate" } });
    expect(await flowersOf(input.email as string)).toHaveLength(0);
    expect(mocks.sendEmail).not.toHaveBeenCalled();
  });
});
