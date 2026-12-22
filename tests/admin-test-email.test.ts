import { beforeEach, describe, expect, it, vi } from "vitest";

/** Gumb „Probni e-mail” u adminu: poruka mora reći je li servis za slanje poruku stvarno prihvatio. */

const mocks = vi.hoisted(() => ({
  sendEmail: vi.fn<() => Promise<boolean>>(),
  env: { resendApiKey: "" as string, mailpitUrl: "" as string, emailFrom: "Trag šape <info@test.local>", siteUrl: "https://test.local" },
}));
vi.mock("@/server/auth", () => ({ requireAdmin: async () => ({ email: "admin@test.local" }) }));
vi.mock("@/server/env", () => ({ env: mocks.env }));
vi.mock("@/server/secrets", () => ({ saveSecrets: vi.fn() }));
vi.mock("@/server/email/send", () => ({ sendEmail: mocks.sendEmail, renderEmail: () => ({ html: "", text: "" }) }));

const { sendTestEmailAction } = await import("@/app/admin/sustav/actions");
const send = async () => (await sendTestEmailAction({ message: null })).message ?? "";

beforeEach(() => {
  mocks.env.resendApiKey = "";
  mocks.env.mailpitUrl = "";
});

describe("probni e-mail", () => {
  it("kad ga Resend odbije, ne tvrdi da je predan", async () => {
    mocks.env.resendApiKey = "re_test";
    mocks.sendEmail.mockResolvedValue(false);
    expect(await send()).toContain("nije prihvatio poruku");
    mocks.sendEmail.mockResolvedValue(true);
    expect(await send()).toContain("Poruka je predana");
  });

  it("isto vrijedi za lokalni sandučić, a bez servisa kaže da slanje nije podešeno", async () => {
    mocks.env.mailpitUrl = "http://127.0.0.1:1";
    mocks.sendEmail.mockResolvedValue(false);
    expect(await send()).toContain("Mailpit) nije prihvatio");
    mocks.env.mailpitUrl = "";
    expect(await send()).toContain("nije podešen");
  });
});
