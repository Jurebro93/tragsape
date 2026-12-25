import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { adminClient, anonClient, cleanupUsers, createDraft, createUser, type TestUser } from "./helpers/supabase";

process.env.HASH_SECRET ??= "testna-tajna-za-sazetke";

const admin = adminClient();
let owner: TestUser;
const flowerIds: string[] = [];

async function leaveFlower(name: string) {
  const { data, error } = await admin
    .from("meadow_flowers")
    .insert({
      name,
      species: "pas",
      petal: "teal",
      status: "pending",
      number: null,
      email: `${crypto.randomUUID().slice(0, 8)}@test.tragsape.local`,
      consent_text: "test",
    })
    .select("id, claim_token, view_key")
    .single();
  if (error || !data) throw new Error(`Trag nije upisan: ${error?.message}`);
  flowerIds.push(data.id);
  const placed = await admin.rpc("confirm_meadow_flower", { p_token: data.claim_token });
  const number = placed.data?.[0]?.number;
  if (placed.error || typeof number !== "number") throw new Error(`Trag nije dobio mjesto: ${placed.error?.message}`);
  return { ...data, number };
}

beforeAll(async () => {
  owner = await createUser("livada-vlasnik");
});

afterAll(async () => {
  if (flowerIds.length > 0) await admin.from("meadow_flowers").delete().in("id", flowerIds);
  await cleanupUsers();
});

describe("Livada sjećanja: ključ za prepoznavanje „Moj cvijet”", () => {
  it("ključ prepoznavanja vraća samo broj vidljivog cvijeta i nije isto što i ključ za potvrdu", async () => {
    const flower = await leaveFlower("Prepoznat");
    expect(flower.view_key).toMatch(/^[0-9a-f]{32}$/);
    expect(flower.view_key).not.toBe(flower.claim_token);

    const found = await admin.rpc("meadow_flower_by_view_key", { p_key: flower.view_key });
    expect(found.error).toBeNull();
    expect(found.data).toBe(flower.number);

    // Ključ za potvrdu ne prolazi kao ključ prepoznavanja, a ključ prepoznavanja ne potvrđuje adresu.
    expect((await admin.rpc("meadow_flower_by_view_key", { p_key: flower.claim_token })).data).toBeNull();
    expect((await admin.rpc("confirm_meadow_email", { p_token: flower.view_key })).data ?? []).toEqual([]);
    expect((await admin.rpc("confirm_meadow_flower", { p_token: flower.view_key })).data ?? []).toEqual([]);
    const row = await admin.from("meadow_flowers").select("email_confirmed_at, anniversary_opt_in").eq("id", flower.id).single();
    expect(row.data?.email_confirmed_at).toBeNull();

    // Skriven trag se ne prepoznaje.
    await admin.from("meadow_flowers").update({ status: "hidden" }).eq("id", flower.id);
    expect((await admin.rpc("meadow_flower_by_view_key", { p_key: flower.view_key })).data).toBeNull();
  });

  it("javnost ne može pročitati nijedan ključ niti zvati prepoznavanje", async () => {
    const flower = await leaveFlower("Zatvoren");
    for (const client of [anonClient(), owner.client]) {
      // Stupci view_key i claim_token nisu dodijeljeni javnim ulogama.
      expect((await client.from("meadow_flowers").select("view_key" as "id").eq("id", flower.id)).error).not.toBeNull();
      expect((await client.from("meadow_flowers").select("claim_token" as "id").eq("id", flower.id)).error).not.toBeNull();
      expect((await client.rpc("meadow_flower_by_view_key", { p_key: flower.view_key })).error).not.toBeNull();
      // Javni podaci traga i dalje se čitaju.
      const open = await client.from("meadow_flowers").select("number, name").eq("id", flower.id).single();
      expect(open.data?.name).toBe("Zatvoren");
    }
  });
});

describe("Livada sjećanja: ruta /api/livada/moj", () => {
  const ask = async (body: unknown) => {
    const { POST } = await import("@/app/api/livada/moj/route");
    return POST(
      new Request("http://localhost/api/livada/moj", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-forwarded-for": `10.9.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}` },
        body: typeof body === "string" ? body : JSON.stringify(body),
      }),
    );
  };

  it("za ispravan ključ vraća samo broj cvijeta, a sve drugo odbija", async () => {
    const flower = await leaveFlower("Iz e-maila");
    const ok = await ask({ key: flower.view_key });
    expect(ok.status).toBe(200);
    expect(await ok.json()).toEqual({ number: flower.number });

    // Ključ za potvrdu adrese ovdje ne vrijedi, kao ni nepoznat, prazan ili neispravan ključ.
    for (const key of [flower.claim_token, "0".repeat(32), "", "nije-kljuc", 42]) {
      expect((await ask({ key })).status).toBe(404);
    }
    expect((await ask("nije json")).status).toBe(400);
  });
});

describe("Sat svijeća: sažetak večeri", () => {
  it("zbraja samo svijeće javnih objavljenih spomena u zadanom razdoblju", async () => {
    const publicId = await createDraft(owner.client, "Javni");
    await owner.client.rpc("publish_memorial", { p_id: publicId });
    const unlistedId = await createDraft(owner.client, "Samo s poveznicom");
    await owner.client.rpc("publish_memorial", { p_id: unlistedId });
    await admin.from("memorials").update({ tier: "memorial" }).eq("id", unlistedId);
    await owner.client.rpc("set_memorial_visibility", { p_id: unlistedId, p_visibility: "unlisted" });
    const privateId = await createDraft(owner.client, "Privatni");
    await owner.client.rpc("publish_memorial", { p_id: privateId });
    await admin.from("memorials").update({ tier: "memorial" }).eq("id", privateId);
    await owner.client.rpc("set_memorial_visibility", { p_id: privateId, p_visibility: "private" });
    const draftId = await createDraft(owner.client, "Nacrt");
    const visibility = await admin.from("memorials").select("id, visibility, status").in("id", [unlistedId, privateId]);
    expect((visibility.data ?? []).map((row) => row.visibility).sort()).toEqual(["private", "unlisted"]);

    // Razdoblje daleko u prošlosti, da test ne ovisi o drugim svijećama u bazi.
    const since = "2001-03-10T17:00:00Z";
    const until = "2001-03-10T23:00:00Z";
    const candle = (memorialId: string, at: string) =>
      admin.from("candles").insert({ memorial_id: memorialId, day: at.slice(0, 10), visitor_hash: `test-${crypto.randomUUID()}`, created_at: at });
    const inserts = await Promise.all([
      candle(publicId, "2001-03-10T18:00:00Z"),
      candle(publicId, "2001-03-10T20:30:00Z"),
      candle(publicId, "2001-03-10T23:00:00Z"), // točno na kraju razdoblja: ne ulazi
      candle(publicId, "2001-03-10T16:59:00Z"), // prije početka: ne ulazi
      candle(unlistedId, "2001-03-10T19:00:00Z"),
      candle(privateId, "2001-03-10T19:00:00Z"),
      candle(draftId, "2001-03-10T19:00:00Z"),
    ]);
    for (const insert of inserts) expect(insert.error).toBeNull();

    const summary = await anonClient().rpc("evening_candle_summary", { p_since: since, p_until: until });
    expect(summary.error).toBeNull();
    expect(Number(summary.data?.[0]?.candles)).toBe(2);
    expect(Number(summary.data?.[0]?.pets)).toBe(1);
    // Odgovor nosi samo dva zbroja: nikakva imena ni adrese spomena.
    expect(Object.keys(summary.data?.[0] ?? {}).sort()).toEqual(["candles", "pets"]);
  });
});
