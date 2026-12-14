import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

// E-mail se ne šalje; provjerava se samo što bi bilo poslano.
vi.mock("@/server/email/send", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/server/email/send")>()),
  sendEmail: vi.fn(async () => {}),
}));

import { sendEmail } from "@/server/email/send";
import { sendUpgradeOffers } from "@/server/owner/upgrade-offer";
import { adminClient, cleanupUsers, createAnonymousUser, createDraft, createUser, type TestUser } from "./helpers/supabase";

/**
 * Jednokratna ponuda Memorijala vlasniku besplatnog spomena (odluka vlasnika 14. 12. 2026.):
 * samo potvrđenoj adresi, najranije dva dana nakon objave, jednom po vlasniku, nikad za plaćeni spomen.
 */

const service = adminClient();
const later = () => new Date(Date.now() + 3 * 24 * 60 * 60 * 1000);
let freeOwner: TestUser;
let paidOwner: TestUser;
const promoEmails: string[] = [];

function sentTo(email: string) {
  return vi.mocked(sendEmail).mock.calls.filter(([input]) => input.to === email);
}

beforeAll(async () => {
  [freeOwner, paidOwner] = await Promise.all([createUser("ponuda-besplatni"), createUser("ponuda-placeni")]);
  promoEmails.push(freeOwner.email.toLowerCase());
  const freeId = await createDraft(freeOwner.client, "Ponuda");
  expect((await freeOwner.client.rpc("publish_memorial", { p_id: freeId })).error).toBeNull();
  const paidId = await createDraft(paidOwner.client, "Placeni");
  expect((await paidOwner.client.rpc("publish_memorial", { p_id: paidId })).error).toBeNull();
  // Plaćeni paket postavlja se servisnim ključem, kao što to radi ispunjenje narudžbe.
  expect((await service.from("memorials").update({ tier: "memorial" }).eq("id", paidId)).error).toBeNull();
});

afterAll(async () => {
  const { data } = await service.from("email_coupons").select("promo_code_id").in("email_normalized", promoEmails);
  const ids = (data ?? []).map((row) => row.promo_code_id);
  if (ids.length > 0) await service.from("promo_codes").delete().in("id", ids);
  await cleanupUsers();
});

describe("ponuda Memorijala", () => {
  it("ne šalje se prije isteka dva dana", async () => {
    vi.mocked(sendEmail).mockClear();
    await sendUpgradeOffers(new Date());
    expect(sentTo(freeOwner.email)).toHaveLength(0);
  });

  it("vlasnik besplatnog spomena dobiva jedan e-mail s kodom, a ponovljeno pokretanje ne šalje drugi", async () => {
    vi.mocked(sendEmail).mockClear();
    await sendUpgradeOffers(later());
    const mails = sentTo(freeOwner.email);
    expect(mails).toHaveLength(1);
    expect(mails[0][0].subject).toContain("Ponuda");
    expect(mails[0][0].text).toMatch(/TRAG-[A-Z0-9]{6}/);
    expect(sentTo(paidOwner.email)).toHaveLength(0);

    vi.mocked(sendEmail).mockClear();
    await sendUpgradeOffers(later());
    expect(sentTo(freeOwner.email)).toHaveLength(0);
  });

  it("anonimni vlasnik s nepotvrđenom adresom ne dobiva ponudu", async () => {
    const anonymous = await createAnonymousUser();
    const id = await createDraft(anonymous.client, "Anonimni");
    const email = `ponuda-anon-${crypto.randomUUID().slice(0, 8)}@test.tragsape.local`;
    expect((await anonymous.client.auth.updateUser({ email })).error).toBeNull();
    expect((await anonymous.client.rpc("publish_memorial", { p_id: id })).error).toBeNull();
    vi.mocked(sendEmail).mockClear();
    await sendUpgradeOffers(later());
    expect(sentTo(email)).toHaveLength(0);
    const { data } = await service.from("upgrade_offers").select("user_id").eq("user_id", anonymous.id);
    expect(data).toEqual([]);
  });
});
