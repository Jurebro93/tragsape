import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Viewer } from "@/server/auth";
import type { Client } from "./helpers/supabase";

/** Kad servis za e-mail odbije poruku, ni vlasnik ni admin ne smiju vidjeti da je poslana. */

const session: { viewer: Viewer | null; client: Client | null } = { viewer: null, client: null };
const mocks = vi.hoisted(() => ({ refresh: vi.fn(), sendEmail: vi.fn() }));

vi.mock("next/cache", () => ({ refresh: mocks.refresh, updateTag: vi.fn(), cacheLife: vi.fn(), cacheTag: vi.fn(), revalidateTag: vi.fn() }));
vi.mock("@/server/auth", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/server/auth")>()),
  getViewer: vi.fn(async () => session.viewer),
  requireAdmin: vi.fn(async () => session.viewer),
}));
vi.mock("@/server/supabase/session", () => ({ createSessionClient: async () => session.client }));
vi.mock("@/server/email/send", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/server/email/send")>()),
  sendEmail: mocks.sendEmail,
}));

import { answerRequestAction } from "@/app/admin/pitanja/actions";
import { inviteMemberAction } from "@/app/moji-ljubimci/[id]/suradnici/actions";
import { owner as ownerMessages } from "@/messages/hr/owner";
import { requests } from "@/messages/hr/requests";
import { publishedMemorial } from "./helpers/public-routes";
import { adminClient, cleanupUsers, createUser, type TestUser } from "./helpers/supabase";

const admin = adminClient();
let owner: TestUser;
let requestId = "";
const slug = "probni-clanak";

/** Admin u bazi ima ista prava nad pitanjima; članak se podmeće jer ih lokalna baza ne mora imati. */
function adminSession(): Client {
  const article = { data: { title: "Probni članak" }, error: null };
  const articles = { select: () => articles, eq: () => articles, maybeSingle: async () => article };
  return { from: (table: string) => (table === "articles" ? articles : admin.from(table as "topic_requests")) } as unknown as Client;
}

beforeAll(async () => {
  owner = await createUser("ishod-eposte");
  const { data, error } = await admin
    .from("topic_requests")
    .insert({ question: "Probno pitanje o ishodu slanja?", email: "citatelj@example.com", page: null, consent_text: "test", ip_hash: "test" })
    .select("id")
    .single();
  expect(error).toBeNull();
  requestId = data!.id;
});

beforeEach(() => {
  mocks.refresh.mockClear();
  mocks.sendEmail.mockReset();
});

afterAll(async () => {
  await admin.from("topic_requests").delete().eq("id", requestId);
  await cleanupUsers();
});

describe("ishod slanja e-maila", () => {
  it("pozivnica suradniku: greška kad poruka nije otišla, a popis se svejedno osvježi", async () => {
    const memorial = await publishedMemorial(owner, "private");
    session.viewer = { id: owner.id, email: owner.email, isAnonymous: false };
    session.client = owner.client;
    const form = new FormData();
    form.set("email", "sestra@example.com");
    mocks.sendEmail.mockResolvedValue(false);
    expect(await inviteMemberAction(memorial.id, { error: null }, form)).toEqual({ error: ownerMessages.members.errors.notSent });
    expect(mocks.refresh).toHaveBeenCalledTimes(1);
    mocks.sendEmail.mockResolvedValue(true);
    expect(await inviteMemberAction(memorial.id, { error: null }, form)).toMatchObject({ error: null, done: true });
  });

  it("odgovor čitatelju: pitanje se vraća u prijašnje stanje i može se poslati ponovno, ali samo jednom uspješno", async () => {
    session.client = adminSession();
    const form = new FormData();
    form.set("slug", slug);
    const stored = async () =>
      (await admin.from("topic_requests").select("status, article_slug, notified_at").eq("id", requestId).single()).data;

    mocks.sendEmail.mockResolvedValue(false);
    expect(await answerRequestAction(requestId, { error: null }, form)).toEqual({ error: requests.admin.errors.notSent });
    expect(await stored()).toEqual({ status: "new", article_slug: null, notified_at: null });

    mocks.sendEmail.mockResolvedValue(true);
    expect(await answerRequestAction(requestId, { error: null }, form)).toEqual({ error: null, done: true });
    expect(await stored()).toMatchObject({ status: "answered", article_slug: slug });
    expect((await stored())!.notified_at).not.toBeNull();
    await answerRequestAction(requestId, { error: null }, form);
    expect(mocks.sendEmail).toHaveBeenCalledTimes(2);
  });
});
