import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Obavijest vlasniku o novoj poruci u knjizi sjećanja: tekst dolazi iz središnjih poruka, a primatelj
 * iz pohranjenog vlasništva spomena, nikad iz zahtjeva.
 */

const mocks = vi.hoisted(() => ({
  target: vi.fn(),
  insert: vi.fn(),
  getUserById: vi.fn(),
  sendEmail: vi.fn(),
}));

vi.mock("next/cache", () => ({ revalidateTag: vi.fn() }));
vi.mock("@/server/env", () => ({ env: { siteUrl: "https://primjer.test" } }));
vi.mock("@/server/public/visitor", () => ({
  dailyIpHash: () => "sazetak",
  findPublicTarget: mocks.target,
  passesTurnstile: async () => true,
  withinRateLimit: async () => true,
}));
vi.mock("@/server/supabase/admin", () => ({
  createAdminClient: () => ({
    from: () => ({ insert: mocks.insert }),
    auth: { admin: { getUserById: mocks.getUserById } },
  }),
}));
vi.mock("@/server/email/send", () => ({
  renderEmail: (input: { heading: string; paragraphs: string[]; button?: { label: string; url: string }; footnote?: string }) => ({
    html: "",
    text: [input.heading, ...input.paragraphs, input.button?.label, input.button?.url, input.footnote].join("\n"),
  }),
  sendEmail: mocks.sendEmail,
}));

import { POST } from "@/app/api/poruke/route";
import { owner } from "@/messages/hr/owner";

const MEMORIAL_ID = "11111111-2222-4333-8444-555555555555";
const text = owner.guestbookEmail;

function message(extra: Record<string, unknown> = {}): Request {
  return new Request("http://localhost/api/poruke", {
    method: "POST",
    body: JSON.stringify({ memorialId: MEMORIAL_ID, name: "Ana", message: "Mislimo na vas.", elapsedMs: 5000, ...extra }),
  });
}

function target(guestbookMode: string, name = "Medo") {
  return { id: MEMORIAL_ID, ownerId: "vlasnik", slug: "medo", name, guestbookMode };
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.insert.mockResolvedValue({ error: null });
  mocks.getUserById.mockResolvedValue({ data: { user: { email: "vlasnik@primjer.hr" } } });
});

describe("obavijest o poruci u knjizi sjećanja", () => {
  it("poruka koja čeka odobrenje: naslov, tekst i gumb iz središnjih poruka", async () => {
    mocks.target.mockResolvedValue(target("moderated"));
    expect(await (await POST(message())).json()).toEqual({ status: "pending" });
    const mail = mocks.sendEmail.mock.calls[0][0] as { to: string; subject: string; text: string };
    expect(mail.to).toBe("vlasnik@primjer.hr");
    expect(mail.subject).toBe(text.pending.subject);
    expect(mail.text).toContain(text.pending.heading);
    expect(mail.text).toContain("Na spomenu „Medo” stigla je poruka. Piše Ana:");
    expect(mail.text).toContain("„Mislimo na vas.”");
    expect(mail.text).toContain(text.pending.note);
    expect(mail.text).toContain(text.cta);
    expect(mail.text).toContain(`https://primjer.test/moji-ljubimci/${MEMORIAL_ID}#poruke`);
    expect(mail.text).toContain(text.footnote);
    expect(mail.text).not.toMatch(/\{\w+\}/);
  });

  it("odmah objavljena poruka ima svoj naslov i napomenu", async () => {
    mocks.target.mockResolvedValue(target("open", ""));
    expect(await (await POST(message())).json()).toEqual({ status: "approved" });
    const mail = mocks.sendEmail.mock.calls[0][0] as { subject: string; text: string };
    expect(mail.subject).toBe(text.approved.subject);
    expect(mail.text).toContain(text.approved.note);
    expect(mail.text).toContain(`„${text.unnamed}”`);
  });

  it("primatelj je vlasnik iz baze, a ne adresa iz zahtjeva", async () => {
    mocks.target.mockResolvedValue(target("open"));
    await POST(message({ email: "posjetitelj@primjer.hr", ownerId: "netko-drugi", to: "napadac@primjer.hr" }));
    expect(mocks.getUserById).toHaveBeenCalledWith("vlasnik");
    expect(mocks.sendEmail.mock.calls[0][0].to).toBe("vlasnik@primjer.hr");
  });

  it("vlasnik bez potvrđene adrese ne dobiva ništa, a zatvorena knjiga ne prima poruku", async () => {
    mocks.target.mockResolvedValue(target("open"));
    mocks.getUserById.mockResolvedValue({ data: { user: { email: null } } });
    await POST(message());
    expect(mocks.sendEmail).not.toHaveBeenCalled();

    mocks.target.mockResolvedValue(target("off"));
    expect((await POST(message())).status).toBe(404);
    expect(mocks.insert).toHaveBeenCalledTimes(1);
  });
});
