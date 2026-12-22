import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { adminClient, cleanupUsers, createAnonymousUser, createDraft, createUser, type TestUser } from "./helpers/supabase";

/**
 * Preuzimanje nacrta na račun (`claim_drafts`): s nacrtom idu i narudžbe i prava na paket, a tuđe se ne
 * može preuzeti ni bez tokena ni s njim.
 */

const service = adminClient();
let account: TestUser;
let stranger: TestUser;

type Buyer = { id: string; memorialId: string; paidOrderId: string; pendingOrderId: string };

async function createOrder(userId: string, memorialId: string): Promise<string> {
  const { data, error } = await service.rpc("create_order", {
    p_order: { user_id: userId, email: "kupac@example.com", subtotal_cents: 1900, discount_cents: 0, total_cents: 1900 },
    p_lines: [
      {
        kind: "memorial",
        product_key: "memorial",
        memorial_id: memorialId,
        unit_amount_cents: 1900,
        discount_cents: 0,
        total_cents: 1900,
        meta: { publish: true, visibility: "private" },
      },
    ],
  });
  expect(error).toBeNull();
  return data!;
}

const fulfill = (orderId: string) =>
  service.rpc("fulfill_order", { p_order_id: orderId, p_payment_intent: `pi_${crypto.randomUUID()}`, p_email: "" });

/** Vlasnik s jednim plaćenim spomenom i jednim nacrtom čija uplata još traje. */
async function buyerWithOrders(user: Pick<TestUser, "id" | "client">): Promise<Buyer & { waitingId: string }> {
  const memorialId = await createDraft(user.client, "Luna");
  const paidOrderId = await createOrder(user.id, memorialId);
  expect((await fulfill(paidOrderId)).error).toBeNull();
  const waitingId = await createDraft(user.client, "Maza");
  return { id: user.id, memorialId, paidOrderId, waitingId, pendingOrderId: await createOrder(user.id, waitingId) };
}

async function owners(buyer: Buyer) {
  const [memorial, orders, entitlements] = await Promise.all([
    service.from("memorials").select("owner_id").eq("id", buyer.memorialId).single(),
    service.from("orders").select("user_id").in("id", [buyer.paidOrderId, buyer.pendingOrderId]),
    service.from("entitlements").select("owner_id").eq("memorial_id", buyer.memorialId),
  ]);
  return {
    memorial: memorial.data!.owner_id,
    orders: orders.data!.map((row) => row.user_id),
    entitlements: entitlements.data!.map((row) => row.owner_id),
  };
}

const allOwnedBy = (id: string) => ({ memorial: id, orders: [id, id], entitlements: [id] });

beforeAll(async () => {
  [account, stranger] = await Promise.all([createUser("preuzima-narudzbu"), createUser("preuzima-stranac")]);
});

afterAll(cleanupUsers);

describe("preuzimanje nacrta s narudžbama", () => {
  it("narudžba i pravo prate spomen, novi ih račun vidi, a uplata koja stigne poslije ispunjava se na njemu", async () => {
    const anonymous = await createAnonymousUser();
    const other = await createAnonymousUser();
    const mine = await buyerWithOrders(anonymous);
    const theirs = await buyerWithOrders(other);
    const { data: token } = await anonymous.client.rpc("create_draft_claim");
    expect((await account.client.from("orders").select("id")).data).toEqual([]);

    expect((await account.client.rpc("claim_drafts", { p_token: token! })).data).toBe(2);

    expect(await owners(mine)).toEqual(allOwnedBy(account.id));
    // Tuđi anonimni kupac zadržava sve svoje.
    expect(await owners(theirs)).toEqual(allOwnedBy(other.id));
    // Kroz RLS: narudžbe i pravo sada vidi novi račun, a stari korisnik više ne.
    const visible = await account.client.from("orders").select("id").order("id");
    expect(visible.data!.map((row) => row.id)).toEqual([mine.paidOrderId, mine.pendingOrderId].sort());
    expect((await account.client.from("entitlements").select("memorial_id")).data).toEqual([{ memorial_id: mine.memorialId }]);
    expect((await anonymous.client.from("orders").select("id")).data).toEqual([]);

    // Kupac je platio dok se prijavljivao: paket ide na preuzeti spomen, a ne u „nije primijenjeno".
    const late = await fulfill(mine.pendingOrderId);
    expect(late.data).toMatchObject({ status: "fulfilled", user_id: account.id, issues: [] });
    const { data: waiting } = await service.from("memorials").select("tier, visibility").eq("id", mine.waitingId).single();
    expect(waiting).toEqual({ tier: "memorial", visibility: "private" });
  });

  it("tuđe se ne može preuzeti: pogrešan i potrošen token, anonimni račun i token vlasnika koji više nije anoniman", async () => {
    const anonymous = await createAnonymousUser();
    const buyer = await buyerWithOrders(anonymous);
    const { data: token } = await anonymous.client.rpc("create_draft_claim");

    expect((await stranger.client.rpc("claim_drafts", { p_token: "pogresan-token" })).data).toBe(0);
    const thief = await createAnonymousUser();
    expect((await thief.client.rpc("claim_drafts", { p_token: token! })).error?.message).toContain("email_required");
    expect(await owners(buyer)).toEqual(allOwnedBy(anonymous.id));

    // Vlasnik je u međuvremenu potvrdio adresu: njegov račun više nije nacrt koji se može preuzeti.
    const email = `trajni-${crypto.randomUUID().slice(0, 8)}@test.tragsape.local`;
    expect((await service.auth.admin.updateUserById(anonymous.id, { email, email_confirm: true })).error).toBeNull();
    expect((await stranger.client.rpc("claim_drafts", { p_token: token! })).data).toBe(0);
    expect(await owners(buyer)).toEqual(allOwnedBy(anonymous.id));

    const second = await createAnonymousUser();
    const claimed = await buyerWithOrders(second);
    const { data: once } = await second.client.rpc("create_draft_claim");
    expect((await account.client.rpc("claim_drafts", { p_token: once! })).data).toBe(2);
    expect((await stranger.client.rpc("claim_drafts", { p_token: once! })).data).toBe(0);
    expect(await owners(claimed)).toEqual(allOwnedBy(account.id));
  });
});
