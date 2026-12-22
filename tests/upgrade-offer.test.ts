import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

// E-mail se ne šalje; provjerava se samo što bi bilo poslano.
vi.mock("@/server/email/send", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/server/email/send")>()),
  sendEmail: vi.fn(async () => true),
}));

import { sendEmail } from "@/server/email/send";
import { offerUrl, sendUpgradeOffers } from "@/server/owner/upgrade-offer";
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
    // Gumb vodi na pregled tog spomena s već upisanim kodom iz iste poruke.
    const code = /TRAG-[A-Z0-9]{6}/.exec(mails[0][0].text)![0];
    const { data: memorial } = await service.from("memorials").select("id").eq("owner_id", freeOwner.id).single();
    expect(mails[0][0].html).toContain(`/izradi/${memorial!.id}/pregled?kod=${code}&amp;utm_source=email`);
    const { data: offer } = await service.from("upgrade_offers").select("delivered_at, failed_at, attempts").eq("user_id", freeOwner.id).single();
    expect(offer).toMatchObject({ failed_at: null, attempts: 1 });
    expect(offer!.delivered_at).not.toBeNull();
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

  it("stariji vlasnici bez potvrđene adrese ne zauzimaju mjesto novijima", async () => {
    const [blocked, waiting] = await Promise.all([createAnonymousUser(), createUser("ponuda-na-redu")]);
    promoEmails.push(waiting.email.toLowerCase());
    const olderId = await createDraft(blocked.client, "Stariji");
    expect((await blocked.client.auth.updateUser({ email: `ponuda-ceka-${crypto.randomUUID().slice(0, 8)}@test.tragsape.local` })).error).toBeNull();
    expect((await blocked.client.rpc("publish_memorial", { p_id: olderId })).error).toBeNull();
    const newerId = await createDraft(waiting.client, "Noviji");
    expect((await waiting.client.rpc("publish_memorial", { p_id: newerId })).error).toBeNull();
    // Oba su na samom početku popisa, a mjesta je za jednu ponudu.
    await service.from("memorials").update({ published_at: "2001-01-01T00:00:00Z" }).eq("id", olderId);
    await service.from("memorials").update({ published_at: "2001-01-02T00:00:00Z" }).eq("id", newerId);
    vi.mocked(sendEmail).mockClear();
    const summary = await sendUpgradeOffers(later(), 1);
    expect(summary.sent).toBe(1);
    expect(sentTo(waiting.email)).toHaveLength(1);
  });

  it("neuspjelo slanje ne ponavlja se istog dana, da ponovljeni pozivi posla ne potroše sve pokušaje", async () => {
    const user = await createUser("ponuda-isti-dan");
    promoEmails.push(user.email.toLowerCase());
    const id = await createDraft(user.client, "Isti dan");
    expect((await user.client.rpc("publish_memorial", { p_id: id })).error).toBeNull();
    const now = later();
    expect(
      (await service.from("upgrade_offers").insert({ user_id: user.id, memorial_id: id, failed_at: new Date(now.getTime() - 60_000).toISOString() })).error,
    ).toBeNull();
    vi.mocked(sendEmail).mockClear();
    await sendUpgradeOffers(now);
    expect(sentTo(user.email)).toHaveLength(0);
    await sendUpgradeOffers(new Date(now.getTime() + 24 * 60 * 60 * 1000));
    expect(sentTo(user.email)).toHaveLength(1);
  });

  it("neuspjelo slanje se bilježi i ponavlja, a nakon uspjeha više ne; kod ostaje isti", async () => {
    const retryOwner = await createUser("ponuda-ponavljanje");
    promoEmails.push(retryOwner.email.toLowerCase());
    const id = await createDraft(retryOwner.client, "Ponovi");
    expect((await retryOwner.client.rpc("publish_memorial", { p_id: id })).error).toBeNull();
    const offer = async () =>
      (await service.from("upgrade_offers").select("delivered_at, failed_at, attempts").eq("user_id", retryOwner.id).maybeSingle()).data;
    const failing = (input: { to: string }) => Promise.resolve(input.to !== retryOwner.email);

    // Servis odbije poruku: zapis postoji (pravilo jedne poruke), ali je označen kao neuspio.
    vi.mocked(sendEmail).mockClear();
    vi.mocked(sendEmail).mockImplementation(failing);
    const first = await sendUpgradeOffers(later());
    expect(first.failed).toBeGreaterThanOrEqual(1);
    expect(sentTo(retryOwner.email)).toHaveLength(1);
    const firstCode = /TRAG-[A-Z0-9]{6}/.exec(sentTo(retryOwner.email)[0][0].text)![0];
    expect(await offer()).toMatchObject({ delivered_at: null, attempts: 1 });
    expect((await offer())!.failed_at).not.toBeNull();

    // Sljedeće pokretanje ponavlja samo taj neuspjeli redak, s istim kodom.
    vi.mocked(sendEmail).mockClear();
    vi.mocked(sendEmail).mockImplementation(async () => true);
    await sendUpgradeOffers(later());
    expect(sentTo(retryOwner.email)).toHaveLength(1);
    expect(sentTo(retryOwner.email)[0][0].text).toContain(firstCode);
    expect(sentTo(freeOwner.email)).toHaveLength(0);
    expect(await offer()).toMatchObject({ failed_at: null, attempts: 2 });
    expect((await offer())!.delivered_at).not.toBeNull();

    // Poslana ponuda se više ne šalje.
    vi.mocked(sendEmail).mockClear();
    await sendUpgradeOffers(later());
    expect(sentTo(retryOwner.email)).toHaveLength(0);
  });

  it("slanje koje stalno ne uspijeva staje nakon tri pokušaja, a prekinuto slanje se ne ponavlja", async () => {
    const stuck = await createUser("ponuda-zapelo");
    const interrupted = await createUser("ponuda-prekinuto");
    promoEmails.push(stuck.email.toLowerCase(), interrupted.email.toLowerCase());
    for (const user of [stuck, interrupted]) {
      const id = await createDraft(user.client, "Zapelo");
      expect((await user.client.rpc("publish_memorial", { p_id: id })).error).toBeNull();
    }
    // Zapis bez oznake ishoda: posao je stao usred slanja i ne zna se je li poruka otišla.
    expect((await service.from("upgrade_offers").insert({ user_id: interrupted.id })).error).toBeNull();

    vi.mocked(sendEmail).mockClear();
    vi.mocked(sendEmail).mockImplementation(async () => false);
    try {
      for (let run = 0; run < 5; run += 1) {
        await sendUpgradeOffers(later());
      }
    } finally {
      vi.mocked(sendEmail).mockImplementation(async () => true);
    }
    expect(sentTo(stuck.email)).toHaveLength(3);
    expect(sentTo(interrupted.email)).toHaveLength(0);
    const { data } = await service.from("upgrade_offers").select("delivered_at, attempts").eq("user_id", stuck.id).single();
    expect(data).toEqual({ delivered_at: null, attempts: 3 });
  });

  it("zapise o ponudama ne čita ni vlasnik spomena", async () => {
    expect((await freeOwner.client.from("upgrade_offers").select("user_id")).data).toEqual([]);
  });

  it("poveznica nosi kod samo kad je izdan", () => {
    const id = "00000000-0000-4000-8000-000000000000";
    expect(offerUrl(id, "TRAG-ABC123")).toMatch(new RegExp(`/izradi/${id}/pregled\\?kod=TRAG-ABC123&utm_source=email&utm_medium=ponuda&utm_campaign=memorijal$`));
    expect(offerUrl(id, null)).not.toContain("kod=");
  });
});
