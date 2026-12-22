import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import type { Viewer } from "@/server/auth";
import type { Client } from "./helpers/supabase";

/**
 * „Pošalji potvrdu ponovno”: dok je zadnja potvrda mlađa od minute, odgovor je „pričekaj” i pokušaj
 * se NE oduzima od satnog ograničenja. Baza i Supabase Auth su lokalni; e-mail stiže u Mailpit.
 */

const session: { viewer: Viewer | null; client: Client | null } = { viewer: null, client: null };

vi.mock("next/cache", () => ({ refresh: vi.fn() }));
vi.mock("@/server/auth", () => ({ getViewer: async () => session.viewer }));
vi.mock("@/server/supabase/session", () => ({ createSessionClient: async () => session.client }));
vi.mock("@/server/public/visitor", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/server/public/visitor")>()),
  actionIpHash: async () => `test-${crypto.randomUUID()}`,
}));

import { resendConfirmationAction } from "@/app/spomen/actions";
import { RESEND_PER_HOUR } from "@/server/owner/confirm-email";
import { rateLimitCount } from "./helpers/public-routes";
import { adminClient, cleanupUsers, createAnonymousUser, createUser } from "./helpers/supabase";

const admin = adminClient();
const resend = () => resendConfirmationAction(null, new FormData());

async function pendingOwner() {
  const anonymous = await createAnonymousUser();
  const email = `pricekaj-${crypto.randomUUID().slice(0, 8)}@test.tragsape.local`;
  expect((await anonymous.client.auth.updateUser({ email })).error).toBeNull();
  session.viewer = { id: anonymous.id, email: null, isAnonymous: true } as Viewer;
  session.client = anonymous.client;
  return { ...anonymous, email };
}

beforeAll(() => {
  process.env.HASH_SECRET ??= "testna-tajna-za-sazetke";
});

afterEach(() => {
  vi.useRealTimers();
});

afterAll(async () => {
  await cleanupUsers();
});

describe("ponovno slanje potvrde: „pričekaj” ne troši pokušaj", () => {
  it("odmah nakon slanja svaki dodir dobiva „pričekaj”, bez novog e-maila i bez potrošenog pokušaja", async () => {
    const owner = await pendingOwner();
    const before = await admin.auth.admin.getUserById(owner.id);
    for (let tap = 0; tap < RESEND_PER_HOUR + 3; tap += 1) {
      expect(await resend()).toEqual({ status: "wait" });
    }
    expect(await rateLimitCount(`potvrda-ponovno:${owner.id}`)).toBe(0);
    const after = await admin.auth.admin.getUserById(owner.id);
    expect(after.data.user?.email_change_sent_at).toBe(before.data.user?.email_change_sent_at);
  });

  it("nakon minute šalje ponovno, i tek tada troši pokušaj; puni broj pokušaja je i dalje na raspolaganju", async () => {
    const owner = await pendingOwner();
    for (let tap = 0; tap < RESEND_PER_HOUR + 3; tap += 1) {
      expect(await resend()).toEqual({ status: "wait" });
    }
    let ahead = 0;
    for (let attempt = 1; attempt <= RESEND_PER_HOUR; attempt += 1) {
      // Lokalni Supabase traži sekundu stvarnog razmaka; minuta se ovdje preskače satom testa.
      vi.useRealTimers();
      await new Promise((resolve) => setTimeout(resolve, 1200));
      ahead += 61_000;
      vi.useFakeTimers({ toFake: ["Date"] });
      vi.setSystemTime(Date.now() + ahead);
      expect(await resend()).toEqual({ status: "sent", email: owner.email });
      expect(await rateLimitCount(`potvrda-ponovno:${owner.id}`)).toBe(attempt);
    }
    // Satno ograničenje i dalje vrijedi za stvarna slanja.
    vi.setSystemTime(Date.now() + 61_000);
    expect(await resend()).toEqual({ status: "rate" });
    const user = await admin.auth.admin.getUserById(owner.id);
    expect(user.data.user?.is_anonymous).toBe(true);
    expect(user.data.user?.new_email).toBe(owner.email);
  });

  it("bez adrese koja čeka potvrdu i potvrđenom korisniku ne šalje ništa", async () => {
    const anonymous = await createAnonymousUser();
    session.viewer = { id: anonymous.id, email: null, isAnonymous: true } as Viewer;
    session.client = anonymous.client;
    expect(await resend()).toEqual({ status: "failed" });
    const confirmed = await createUser("potvrden");
    session.viewer = { id: confirmed.id, email: confirmed.email, isAnonymous: false } as Viewer;
    session.client = confirmed.client;
    expect(await resend()).toEqual({ status: "failed" });
    expect(await rateLimitCount(`potvrda-ponovno:${confirmed.id}`)).toBe(0);
  });
});
