import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PendingMessages, WaitingPackages } from "@/components/owner/overview";
import type { Memorial } from "@/lib/memorial";
import { pendingMessageCounts, waitingPackages, type WaitingPackage } from "@/server/owner/overview";
import { publishedMemorial, type TestMemorial } from "./helpers/public-routes";
import { adminClient, anonClient, cleanupUsers, createUser, type TestUser } from "./helpers/supabase";

/**
 * „Moji ljubimci”: broj poruka koje čekaju vide samo vlasnik i suradnik koji ih smije odobriti, a
 * paket koji čeka na računu samo onaj čiji je.
 */

const admin = adminClient();
let owner: TestUser;
let member: TestUser;
let stranger: TestUser;
let first: TestMemorial;
let second: TestMemorial;

async function message(memorialId: string, status: string) {
  const { error } = await admin.from("guestbook_entries").insert({ memorial_id: memorialId, author_name: "Iva", body: "Pozdrav.", status });
  if (error) {
    throw new Error(error.message);
  }
}

beforeAll(async () => {
  [owner, member, stranger] = await Promise.all([
    createUser("pregled-vlasnik"),
    createUser("pregled-suradnik"),
    createUser("pregled-stranac"),
  ]);
  first = await publishedMemorial(owner, "public", "Prvi");
  second = await publishedMemorial(owner, "public", "Drugi");
  for (const status of ["pending", "pending", "approved", "hidden", "removed"]) {
    await message(first.id, status);
  }
  await message(second.id, "approved");
  await admin.from("memorials").update({ tier: "memorial" }).eq("id", first.id);
});

afterAll(async () => {
  await cleanupUsers();
});

describe("poruke koje čekaju odobrenje", () => {
  it("vlasnik dobiva točan broj po spomenu, a spomen bez neodobrenih nema broj", async () => {
    const counts = await pendingMessageCounts(owner.client, [first.id, second.id]);
    expect([...counts]).toEqual([[first.id, 2]]);
    expect((await pendingMessageCounts(owner.client, [])).size).toBe(0);
  });

  it("stranac i posjetitelj ne saznaju da poruke čekaju, ni na javnom spomenu", async () => {
    expect((await pendingMessageCounts(stranger.client, [first.id])).size).toBe(0);
    expect((await pendingMessageCounts(anonClient(), [first.id])).size).toBe(0);
  });

  it("suradnik broj vidi tek kad prihvati pozivnicu, i samo dok ima pravo uređivanja", async () => {
    const invited = await owner.client.rpc("invite_member", { p_memorial_id: first.id, p_email: member.email });
    expect((await pendingMessageCounts(member.client, [first.id])).size).toBe(0);
    expect((await member.client.rpc("accept_member_invite", { p_token: invited.data as string })).error).toBeNull();
    expect((await pendingMessageCounts(member.client, [first.id])).get(first.id)).toBe(2);
    expect((await owner.client.from("memorial_members").delete().eq("memorial_id", first.id)).error).toBeNull();
    expect((await pendingMessageCounts(member.client, [first.id])).size).toBe(0);
  });

  it("oznaka ima ispravnu množinu i vodi na mjesto gdje se poruke odobravaju", () => {
    const render = (count: number) => renderToStaticMarkup(createElement(PendingMessages, { memorialId: "abc", petName: "Medo", count }));
    expect(render(1)).toContain("1 poruka čeka odobrenje");
    expect(render(2)).toContain("2 poruke čekaju odobrenje");
    expect(render(5)).toContain("5 poruka čeka odobrenje");
    expect(render(12)).toContain("12 poruka čeka odobrenje");
    expect(render(21)).toContain("21 poruka čeka odobrenje");
    expect(render(22)).toContain("22 poruke čekaju odobrenje");
    expect(render(2)).toContain('href="/moji-ljubimci/abc#poruke"');
    expect(render(0)).toBe("");
  });
});

/** Plaćeni poklon. Dok ga primatelj ne preuzme, pravo nije ni na čijem računu. */
async function paidGift(tier: "memorial" | "memorial_portrait"): Promise<string> {
  const { data: orderId, error } = await admin.rpc("create_order", {
    p_order: { user_id: owner.id, email: null, subtotal_cents: 1900, discount_cents: 0, total_cents: 1900 },
    p_lines: [
      {
        kind: "gift",
        product_key: tier,
        unit_amount_cents: 1900,
        discount_cents: 0,
        total_cents: 1900,
        meta: { recipient_email: stranger.email, buyer_name: "Ana" },
      },
    ] as never,
  });
  expect(error).toBeNull();
  const fulfilled = await admin.rpc("fulfill_order", {
    p_order_id: orderId as string,
    p_payment_intent: `pi_test_${crypto.randomUUID()}`,
    p_email: "kupac@test.tragsape.local",
  });
  expect(fulfilled.error).toBeNull();
  return (fulfilled.data as { gifts: Array<{ code: string }> }).gifts[0].code;
}

describe("paket koji čeka na računu", () => {
  it("vidi ga samo primatelj koji je poklon preuzeo, dok ga ne iskoristi", async () => {
    const codes = [await paidGift("memorial"), await paidGift("memorial_portrait")];
    expect(await waitingPackages(owner.client, owner.id)).toEqual([]);
    expect(await waitingPackages(stranger.client, stranger.id)).toEqual([]);
    for (const code of codes) {
      expect((await stranger.client.rpc("redeem_gift", { p_code: code })).error).toBeNull();
    }
    const waiting = await waitingPackages(stranger.client, stranger.id);
    expect(waiting.map((item) => item.tier)).toEqual(["memorial", "portrait"]);
    // Tuđi paket se ne može pročitati ni kad se zna čiji je.
    expect(await waitingPackages(owner.client, stranger.id)).toEqual([]);
    expect(await waitingPackages(anonClient(), stranger.id)).toEqual([]);

    const own = await publishedMemorial(stranger, "public", "Žuti");
    const applied = await stranger.client.rpc("apply_entitlement", { p_entitlement_id: waiting[0].id, p_memorial_id: own.id });
    expect(applied.error).toBeNull();
    expect((await waitingPackages(stranger.client, stranger.id)).map((item) => item.id)).toEqual([waiting[1].id]);
  });

  const memorial = (id: string, extra: Partial<Memorial> = {}) =>
    ({ id, name: id, tier: "free", status: "published", ...extra }) as Memorial;
  const render = (packages: WaitingPackage[], memorials: Memorial[]) =>
    renderToStaticMarkup(createElement(WaitingPackages, { packages, memorials }));

  it("kartica kaže što čeka i vodi na pregled spomena na koje se paket smije primijeniti", () => {
    const html = render(
      [{ id: "1", tier: "memorial" }],
      [
        memorial("medo", { status: "draft" }),
        memorial("žuća"),
        memorial("placen", { tier: "memorial" }),
        memorial("skriven", { status: "hidden" }),
        memorial("bezimeni", { name: "" }),
      ],
    );
    expect(html).toContain("Na tvom računu čeka Memorijal.");
    expect(html).toContain('href="/izradi/medo/pregled"');
    expect(html).toContain('href="/izradi/žuća/pregled"');
    for (const id of ["placen", "skriven", "bezimeni"]) {
      expect(html).not.toContain(`/izradi/${id}/`);
    }
    expect(html).toContain('href="/izradi"');
  });

  it("bez spomena vodi na izradu, više paketa navodi pojedinačno, a bez paketa nema kartice", () => {
    expect(render([{ id: "1", tier: "portrait" }], [])).toContain("Na tvom računu čeka Memorijal + Portret.");
    const many = render([{ id: "1", tier: "memorial" }, { id: "2", tier: "portrait" }], []);
    expect(many).toContain("Imaš spremne pakete");
    expect(many.match(/<li/g)).toHaveLength(2);
    expect(render([], [memorial("medo")])).toBe("");
  });
});
