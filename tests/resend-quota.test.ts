import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import type { Viewer } from "@/server/auth";
import type { Client } from "./helpers/supabase";

/**
 * „Pošalji potvrdu ponovno” kad Supabase slanje odbije s 429 iz razloga na koji vlasnik ne utječe
 * (satna kvota e-mailova projekta, ili najmanji razmak dulji od onoga koji aplikacija sama čeka):
 * odgovor je „pričekaj”, ništa nije poslano, i pokušaj se NE oduzima od satnog ograničenja.
 * Baza i Supabase Auth su lokalni; odbijanje se oponaša na samom pozivu `updateUser`.
 */

const session: { viewer: Viewer | null; client: Client | null } = { viewer: null, client: null };
const TEST_IP_HASH = `test-kvota-${crypto.randomUUID()}`;

vi.mock("next/cache", () => ({ refresh: vi.fn() }));
vi.mock("@/server/auth", () => ({ getViewer: async () => session.viewer }));
vi.mock("@/server/supabase/session", () => ({ createSessionClient: async () => session.client }));
vi.mock("@/server/public/visitor", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/server/public/visitor")>()),
  actionIpHash: async () => TEST_IP_HASH,
}));

import { resendConfirmationAction } from "@/app/spomen/actions";
import { RESEND_PER_HOUR } from "@/server/owner/confirm-email";
import { emailRateKey } from "@/server/public/visitor";
import { rateLimitCount } from "./helpers/public-routes";
import { adminClient, cleanupUsers, createAnonymousUser } from "./helpers/supabase";

const admin = adminClient();
const resend = () => resendConfirmationAction(null, new FormData());

/** Klijent čiji `updateUser` odgovara kao Supabase Auth kad je kvota slanja dosegnuta. */
function overQuota(client: Client): Client {
  const auth = Object.create(client.auth) as Client["auth"];
  auth.updateUser = (async () => ({
    data: { user: null },
    error: { name: "AuthApiError", message: "email rate limit exceeded", status: 429, code: "over_email_send_rate_limit" },
  })) as unknown as Client["auth"]["updateUser"];
  const wrapped = Object.create(client) as Client;
  Object.defineProperty(wrapped, "auth", { value: auth });
  return wrapped;
}

async function pendingOwner() {
  const anonymous = await createAnonymousUser();
  const email = `kvota-${crypto.randomUUID().slice(0, 8)}@test.tragsape.local`;
  expect((await anonymous.client.auth.updateUser({ email })).error).toBeNull();
  session.viewer = { id: anonymous.id, email: null, isAnonymous: true } as Viewer;
  session.client = anonymous.client;
  return { ...anonymous, email };
}

const counts = async (owner: { id: string; email: string }) => ({
  user: await rateLimitCount(`potvrda-ponovno:${owner.id}`),
  email: await rateLimitCount(`potvrda-ponovno-email:${emailRateKey(owner.email)}`),
  ip: await rateLimitCount(`potvrda-ponovno-ip:${TEST_IP_HASH}`),
});

beforeAll(() => {
  process.env.HASH_SECRET ??= "testna-tajna-za-sazetke";
});

afterEach(() => {
  vi.useRealTimers();
});

afterAll(async () => {
  await admin.from("rate_limits").delete().eq("key", `potvrda-ponovno-ip:${TEST_IP_HASH}`);
  await cleanupUsers();
});

describe("ponovno slanje potvrde: odbijanje 429 iz Supabasea ne troši pokušaj", () => {
  it("svaki odbijeni dodir dobiva „pričekaj”, brojači ostaju isti, a prvo stvarno slanje i dalje prolazi", async () => {
    const owner = await pendingOwner();
    const real = owner.client;
    // Lokalni Supabase traži sekundu stvarnog razmaka; minuta aplikacije preskače se satom testa.
    await new Promise((resolve) => setTimeout(resolve, 1200));
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(Date.now() + 61_000);
    const before = await admin.auth.admin.getUserById(owner.id);

    session.client = overQuota(real);
    for (let tap = 0; tap < RESEND_PER_HOUR + 3; tap += 1) {
      expect(await resend()).toEqual({ status: "wait" });
      expect(await counts(owner)).toEqual({ user: 0, email: 0, ip: 0 });
    }
    const after = await admin.auth.admin.getUserById(owner.id);
    expect(after.data.user?.email_change_sent_at).toBe(before.data.user?.email_change_sent_at);

    // Kvota se oslobodila: vlasnik nije zaključan i potvrda odlazi.
    session.client = real;
    expect(await resend()).toEqual({ status: "sent", email: owner.email });
    expect(await counts(owner)).toEqual({ user: 1, email: 1, ip: 1 });
  });

  it("vraća se samo pokušaj odbijenog slanja; stvarna slanja ostaju ubrojena i satno ograničenje vrijedi", async () => {
    const owner = await pendingOwner();
    const real = owner.client;
    const baseIp = (await counts(owner)).ip;
    let ahead = 0;
    const step = async () => {
      vi.useRealTimers();
      await new Promise((resolve) => setTimeout(resolve, 1200));
      ahead += 61_000;
      vi.useFakeTimers({ toFake: ["Date"] });
      vi.setSystemTime(Date.now() + ahead);
    };
    for (let attempt = 1; attempt <= RESEND_PER_HOUR; attempt += 1) {
      await step();
      session.client = overQuota(real);
      expect(await resend()).toEqual({ status: "wait" });
      session.client = real;
      expect(await resend()).toEqual({ status: "sent", email: owner.email });
      expect(await counts(owner)).toEqual({ user: attempt, email: attempt, ip: baseIp + attempt });
    }
    await step();
    expect(await resend()).toEqual({ status: "rate" });
  });
});
