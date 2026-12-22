import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { adminClient } from "./helpers/supabase";

/**
 * Stranica potvrde newslettera kaže da je kod poslan e-mailom, pa mora i stići: i kad adresa već ima
 * neiskorišten kod iz drugog izvora. Slanje je zamijenjeno, baza je lokalna.
 */

const mocks = vi.hoisted(() => ({ sendEmail: vi.fn(async () => true) }));
vi.mock("@/server/email/send", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/server/email/send")>()),
  sendEmail: mocks.sendEmail,
}));

const { confirmSubscription } = await import("@/server/newsletter");

const service = adminClient();
const run = crypto.randomUUID().slice(0, 8);
const emails: string[] = [];

type Sent = { to: string; text: string };
const sent = () => (mocks.sendEmail.mock.calls as unknown as Array<[Sent]>).map(([mail]) => mail);

async function pending(name: string): Promise<{ email: string; token: string }> {
  const email = `${name}-${run}@test.tragsape.local`;
  emails.push(email);
  const { data, error } = await service
    .from("newsletter_subscribers")
    .insert({ email, source: "popust", consent_text: "Probna privola" })
    .select("confirm_token")
    .single();
  if (error) throw new Error(error.message);
  return { email, token: data.confirm_token };
}

async function codesOf(email: string): Promise<string[]> {
  const { data } = await service.from("email_coupons").select("promo_code_id, promo_codes(code)").eq("email_normalized", email);
  return (data ?? []).map((row) => (row.promo_codes as unknown as { code: string }).code);
}

beforeEach(() => mocks.sendEmail.mockClear());

afterAll(async () => {
  const { data } = await service.from("email_coupons").select("promo_code_id").in("email_normalized", emails);
  await service.from("newsletter_subscribers").delete().in("email_normalized", emails);
  const ids = (data ?? []).map((row) => row.promo_code_id);
  if (ids.length > 0) await service.from("promo_codes").delete().in("id", ids);
});

describe("kod nakon potvrde newslettera", () => {
  it("nova adresa dobiva nov kod", async () => {
    const { email, token } = await pending("nova");
    expect(await confirmSubscription(token)).toBe(true);
    const [code] = await codesOf(email);
    expect(sent()).toHaveLength(1);
    expect(sent()[0]).toMatchObject({ to: email });
    expect(sent()[0].text).toContain(code);
  });

  it("adresa koja kod već ima dobiva ponovno isti, a drugi se ne izdaje", async () => {
    const { email, token } = await pending("postojeca");
    const code = `NLK-${run.toUpperCase()}`;
    const issued = await service.rpc("issue_email_coupon", {
      p_email: email,
      p_code: code,
      p_percent: 30,
      p_valid_to: new Date(Date.now() + 86400000 * 30).toISOString(),
      p_source: "newsletter",
    });
    expect(issued.error).toBeNull();
    expect(await confirmSubscription(token)).toBe(true);
    expect(await codesOf(email)).toEqual([code]);
    expect(sent()).toHaveLength(1);
    expect(sent()[0].text).toContain(code);
  });

  it("ponovljen klik na potvrdu ne šalje ništa", async () => {
    const { token } = await pending("dvaput");
    expect(await confirmSubscription(token)).toBe(true);
    mocks.sendEmail.mockClear();
    expect(await confirmSubscription(token)).toBe(false);
    expect(mocks.sendEmail).not.toHaveBeenCalled();
  });
});
