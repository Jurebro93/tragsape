import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { checkCorrectionMessage, isCorrectionEmail, normalizeSubject } from "@/lib/corrections";
import { adminClient, anonClient, cleanupUsers, createUser, type TestUser } from "./helpers/supabase";

/**
 * Prijave netočnih podataka i kod za popust kao zahvala: tko smije čitati prijave, tko izdaje kod
 * i da ista adresa ne može skupljati kodove. Provjereno nad lokalnim Supabaseom.
 */

describe("provjera prijave", () => {
  it("opis mora imati od 10 do 2000 znakova", () => {
    expect(checkCorrectionMessage("krivo")).toEqual({ ok: false });
    expect(checkCorrectionMessage("Nova  adresa je   Ilica 1")).toEqual({ ok: true, message: "Nova adresa je Ilica 1" });
    expect(checkCorrectionMessage("a".repeat(2001))).toEqual({ ok: false });
    expect(checkCorrectionMessage(null)).toEqual({ ok: false });
  });

  it("naslov je kratak običan tekst, adresa mora biti ispravna", () => {
    expect(normalizeSubject("  Ambulanta   Šapa ")).toBe("Ambulanta Šapa");
    expect(normalizeSubject("")).toBeNull();
    expect(normalizeSubject("x".repeat(300))).toHaveLength(200);
    expect(isCorrectionEmail("ime@primjer.hr")).toBe(true);
    expect(isCorrectionEmail("ime@primjer")).toBe(false);
  });
});

const service = adminClient();
const anonymous = anonClient();
const run = crypto.randomUUID().slice(0, 8);
let adminUser: TestUser;
let user: TestUser;
const reportIds: string[] = [];
const promoIds = new Set<string>();

async function newReport(): Promise<{ id: string; token: string }> {
  const { data, error } = await service
    .from("correction_reports")
    .insert({ page: "/imenik/veterinar/test", subject: "Test", message: `Probna prijava netočnosti ${run}` })
    .select("id, claim_token")
    .single();
  if (error) throw new Error(error.message);
  reportIds.push(data.id);
  return { id: data.id, token: data.claim_token };
}

let codeSeq = 0;
async function claim(token: string, email: string) {
  codeSeq += 1;
  const result = await service.rpc("claim_correction_coupon", {
    p_token: token,
    p_email: email,
    p_code: `TEST-${run.toUpperCase()}-${codeSeq}`,
    p_percent: 30,
    p_valid_to: new Date(Date.now() + 365 * 86400000).toISOString(),
  });
  return result;
}

beforeAll(async () => {
  [adminUser, user] = await Promise.all([createUser("admin-ispravci"), createUser("korisnik-ispravci")]);
  const promoted = await service.from("profiles").update({ role: "admin" }).eq("id", adminUser.id).select("id");
  expect(promoted.error).toBeNull();
});

afterAll(async () => {
  if (reportIds.length > 0) await service.from("correction_reports").delete().in("id", reportIds);
  if (promoIds.size > 0) await service.from("promo_codes").delete().in("id", [...promoIds]);
  await cleanupUsers();
});

describe("prava na prijave", () => {
  it("posjetitelj i običan korisnik ne čitaju ni ne upisuju prijave izravno", async () => {
    const { id } = await newReport();
    expect((await anonymous.from("correction_reports").select("id").eq("id", id)).error).not.toBeNull();
    const asUser = await user.client.from("correction_reports").select("id").eq("id", id);
    expect(asUser.error ?? asUser.data).not.toEqual([{ id }]);
    const insert = await user.client.from("correction_reports").insert({ page: "/x", message: "Upad mimo poslužitelja" });
    expect(insert.error).not.toBeNull();
    const update = await user.client.from("correction_reports").update({ status: "fixed" }).eq("id", id).select("id");
    expect(update.error ?? update.data).not.toEqual([{ id }]);
  });

  it("admin čita prijave i mijenja stanje, ali ne vidi tajnu ni IP sažetak", async () => {
    const { id } = await newReport();
    const read = await adminUser.client.from("correction_reports").select("id, message, status").eq("id", id);
    expect(read.error).toBeNull();
    expect(read.data).toHaveLength(1);
    expect((await adminUser.client.from("correction_reports").select("claim_token").eq("id", id)).error).not.toBeNull();
    expect((await adminUser.client.from("correction_reports").select("ip_hash").eq("id", id)).error).not.toBeNull();
    const update = await adminUser.client.from("correction_reports").update({ status: "fixed" }).eq("id", id).select("status");
    expect(update.error).toBeNull();
    expect(update.data).toEqual([{ status: "fixed" }]);
    // Promo kod ili e-mail admin kroz prijavu ne mijenja.
    const forbidden = await adminUser.client.from("correction_reports").update({ email: "drugi@primjer.hr" } as never).eq("id", id);
    expect(forbidden.error).not.toBeNull();
  });
});

describe("kod za popust", () => {
  it("izdaje ga samo poslužitelj, nikad posjetitelj ni admin kroz aplikaciju", async () => {
    const { token } = await newReport();
    const args = { p_token: token, p_email: "x@primjer.hr", p_code: `TEST-${run.toUpperCase()}-X`, p_percent: 30, p_valid_to: null as never };
    expect((await anonymous.rpc("claim_correction_coupon", args)).error).not.toBeNull();
    expect((await user.client.rpc("claim_correction_coupon", args)).error).not.toBeNull();
    expect((await adminUser.client.rpc("claim_correction_coupon", args)).error).not.toBeNull();
  });

  it("jednokratan je, 30 %, a ista adresa dobiva isti kod dok ga ne iskoristi", async () => {
    const email = `kupon-${run}@test.tragsape.local`;
    const first = await newReport();
    const issued = await claim(first.token, email);
    expect(issued.error).toBeNull();
    const code = issued.data![0];
    expect(code.reused).toBe(false);

    const promo = await service
      .from("promo_codes")
      .select("id, discount_type, discount_value, max_redemptions, active, valid_to")
      .eq("code", code.code)
      .single();
    expect(promo.error).toBeNull();
    promoIds.add(promo.data!.id);
    expect(promo.data).toMatchObject({ discount_type: "percent", discount_value: 30, max_redemptions: 1, active: true });
    expect(promo.data!.valid_to).not.toBeNull();

    // Ponovni zahtjev za istu prijavu i nova prijava s istom adresom (druga velika slova): isti kod.
    expect((await claim(first.token, email)).data![0].code).toBe(code.code);
    const second = await newReport();
    const again = await claim(second.token, email.toUpperCase());
    expect(again.data![0]).toMatchObject({ code: code.code, reused: true });

    // Kad je kod iskorišten, sljedeća prijava iste adrese dobiva novi.
    await service.from("promo_codes").update({ redeemed_count: 1 }).eq("id", promo.data!.id);
    const third = await newReport();
    const fresh = await claim(third.token, email);
    expect(fresh.error).toBeNull();
    expect(fresh.data![0].code).not.toBe(code.code);
    expect(fresh.data![0].reused).toBe(false);
    const freshPromo = await service.from("promo_codes").select("id").eq("code", fresh.data![0].code).single();
    promoIds.add(freshPromo.data!.id);
  });

  it("bez valjane i svježe prijave nema koda", async () => {
    expect((await claim("0".repeat(48), `nema-${run}@test.tragsape.local`)).error?.message).toContain("not_found");
    const old = await newReport();
    await service
      .from("correction_reports")
      .update({ created_at: new Date(Date.now() - 2 * 86400000).toISOString() })
      .eq("id", old.id);
    expect((await claim(old.token, `staro-${run}@test.tragsape.local`)).error?.message).toContain("not_found");
  });
});

describe("obavijesti admina", () => {
  it("broj novih prijava vidi samo admin", async () => {
    await newReport();
    expect((await user.client.rpc("admin_attention")).error).not.toBeNull();
    expect((await anonymous.rpc("admin_attention")).error).not.toBeNull();
    const result = await adminUser.client.rpc("admin_attention");
    expect(result.error).toBeNull();
    const data = result.data as Record<string, number>;
    expect(data.corrections).toBeGreaterThanOrEqual(1);
    expect(Object.keys(data).sort()).toEqual(
      ["articlesInReview", "corrections", "dedicationsPending", "newMemorials", "newTrails", "petPhotos", "questions", "reports", "stripeErrors"].sort(),
    );
  });
});
