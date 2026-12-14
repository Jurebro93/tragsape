import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { adminClient, anonClient, cleanupUsers, createUser, type TestUser } from "./helpers/supabase";

/**
 * Kod za popust uz potvrđenu prijavu na newsletter (odluka vlasnika 14. 12. 2026.): izdaje ga samo
 * poslužitelj, jednokratan je, a jedna adresa ima najviše jedan neiskorišten kod, i uz newsletter
 * i uz prijavu netočnog podatka.
 */

const service = adminClient();
const run = crypto.randomUUID().slice(0, 8);
let user: TestUser;
let admin: TestUser;
const promoIds = new Set<string>();
const reportIds: string[] = [];
let seq = 0;

function issue(email: string) {
  seq += 1;
  return service.rpc("issue_email_coupon", {
    p_email: email,
    p_code: `NL-${run.toUpperCase()}-${seq}`,
    p_percent: 30,
    p_valid_to: new Date(Date.now() + 365 * 86400000).toISOString(),
    p_source: "newsletter",
  });
}

async function promoOf(code: string) {
  const { data, error } = await service.from("promo_codes").select("id, discount_type, discount_value, max_redemptions").eq("code", code).single();
  if (error) throw new Error(error.message);
  promoIds.add(data.id);
  return data;
}

beforeAll(async () => {
  [user, admin] = await Promise.all([createUser("kupon-korisnik"), createUser("kupon-admin")]);
  expect((await service.from("profiles").update({ role: "admin" }).eq("id", admin.id).select("id")).error).toBeNull();
});

afterAll(async () => {
  if (reportIds.length > 0) await service.from("correction_reports").delete().in("id", reportIds);
  if (promoIds.size > 0) await service.from("promo_codes").delete().in("id", [...promoIds]);
  await cleanupUsers();
});

describe("kod uz newsletter", () => {
  it("izdaje ga samo poslužitelj", async () => {
    const args = { p_email: "x@primjer.hr", p_code: `NL-${run.toUpperCase()}-X`, p_percent: 30, p_valid_to: null as never, p_source: "newsletter" };
    expect((await anonClient().rpc("issue_email_coupon", args)).error).not.toBeNull();
    expect((await user.client.rpc("issue_email_coupon", args)).error).not.toBeNull();
    expect((await admin.client.rpc("issue_email_coupon", args)).error).not.toBeNull();
  });

  it("jednokratan je, 30 %, ista adresa dobiva isti kod dok ga ne iskoristi", async () => {
    const email = `nl-${run}@test.tragsape.local`;
    const first = await issue(email);
    expect(first.error).toBeNull();
    expect(first.data![0].reused).toBe(false);
    expect(await promoOf(first.data![0].code)).toMatchObject({ discount_type: "percent", discount_value: 30, max_redemptions: 1 });

    const again = await issue(email.toUpperCase());
    expect(again.data![0]).toMatchObject({ code: first.data![0].code, reused: true });

    const promo = await promoOf(first.data![0].code);
    await service.from("promo_codes").update({ redeemed_count: 1 }).eq("id", promo.id);
    const fresh = await issue(email);
    expect(fresh.data![0].reused).toBe(false);
    expect(fresh.data![0].code).not.toBe(first.data![0].code);
    await promoOf(fresh.data![0].code);
  });

  it("adresa koja već ima kod za prijavu netočnog podatka ne dobiva drugi, i obrnuto", async () => {
    const email = `oba-${run}@test.tragsape.local`;
    const nl = await issue(email);
    await promoOf(nl.data![0].code);
    const { data: report } = await service
      .from("correction_reports")
      .insert({ page: "/imenik", message: `Probna prijava netočnosti ${run}` })
      .select("id, claim_token")
      .single();
    reportIds.push(report!.id);
    const claimed = await service.rpc("claim_correction_coupon", {
      p_token: report!.claim_token,
      p_email: email,
      p_code: `NL-${run.toUpperCase()}-K`,
      p_percent: 30,
      p_valid_to: new Date(Date.now() + 365 * 86400000).toISOString(),
    });
    expect(claimed.data![0]).toMatchObject({ code: nl.data![0].code, reused: true });

    const other = `drugi-${run}@test.tragsape.local`;
    const { data: report2 } = await service
      .from("correction_reports")
      .insert({ page: "/imenik", message: `Druga probna prijava ${run}` })
      .select("id, claim_token")
      .single();
    reportIds.push(report2!.id);
    const correction = await service.rpc("claim_correction_coupon", {
      p_token: report2!.claim_token,
      p_email: other,
      p_code: `NL-${run.toUpperCase()}-K2`,
      p_percent: 30,
      p_valid_to: new Date(Date.now() + 365 * 86400000).toISOString(),
    });
    await promoOf(correction.data![0].code);
    expect((await issue(other)).data![0]).toMatchObject({ code: correction.data![0].code, reused: true });
  });

  it("odbija neispravnu adresu, a popis kodova vidi samo admin", async () => {
    expect((await issue("bez-afne")).error?.message).toContain("invalid_email");
    expect((await user.client.from("email_coupons").select("id")).data ?? []).toEqual([]);
    expect((await admin.client.from("email_coupons").select("id")).error).toBeNull();
  });
});
