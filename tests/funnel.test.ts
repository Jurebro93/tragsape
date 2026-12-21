import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { adminClient, anonClient, cleanupUsers, createDraft, createUser, type TestUser } from "./helpers/supabase";

/** Lijevak za svaki korak (odluka vlasnika 15. 12. 2026.): koraci po spomenu i brojač otvaranja. */

const service = adminClient();
let owner: TestUser;
let stranger: TestUser;
let admin: TestUser;

beforeAll(async () => {
  [owner, stranger, admin] = await Promise.all([createUser("lijevak-vlasnik"), createUser("lijevak-stranac"), createUser("lijevak-admin")]);
  expect((await service.from("profiles").update({ role: "admin" }).eq("id", admin.id).select("id")).error).toBeNull();
});

afterAll(async () => {
  await cleanupUsers();
});

describe("koraci po spomenu", () => {
  it("novi koraci se bilježe jednom, samo za vlastiti spomen", async () => {
    const id = await createDraft(owner.client, "Lijevak");
    for (const name of ["story_saved", "photo_added", "email_entered", "story_saved"]) {
      expect((await owner.client.rpc("track_funnel", { p_name: name, p_memorial_id: id })).error).toBeNull();
    }
    expect((await stranger.client.rpc("track_funnel", { p_name: "email_entered", p_memorial_id: id })).error).toBeNull();
    const { data } = await service.from("funnel_events").select("name").eq("memorial_id", id).order("name");
    expect((data ?? []).map((row) => row.name)).toEqual(["email_entered", "photo_added", "story_saved"]);
    expect((await owner.client.rpc("track_funnel", { p_name: "izmisljeno", p_memorial_id: id })).error?.message).toContain("invalid_event");
  });
});

describe("brojač otvaranja", () => {
  it("broji samo poslužitelj, samo dopuštene stranice, a brojke vidi samo admin", async () => {
    const day = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Zagreb" }).format(new Date());
    const before = (await service.from("page_views_daily").select("views").eq("day", day).eq("page", "/izradi").maybeSingle()).data?.views ?? 0;
    expect((await service.rpc("count_page_view", { p_page: "/izradi" })).error).toBeNull();
    expect((await service.rpc("count_page_view", { p_page: "/izradi" })).error).toBeNull();
    const after = (await service.from("page_views_daily").select("views").eq("day", day).eq("page", "/izradi").single()).data!.views;
    expect(after).toBe(before + 2);
    // Stranice ponude (od 21. 12. 2026.): naslovnica, cjenik, primjer, poklon, popust.
    for (const page of ["/", "/cjenik", "/primjer", "/poklon", "/popust", "/livada"]) {
      expect((await service.rpc("count_page_view", { p_page: page })).error).toBeNull();
    }
    expect((await service.rpc("count_page_view", { p_page: "/admin" })).error).not.toBeNull();
    expect((await service.rpc("count_page_view", { p_page: "/spomen/medo" })).error).not.toBeNull();
    expect((await anonClient().rpc("count_page_view", { p_page: "/izradi" })).error).not.toBeNull();
    expect((await owner.client.rpc("count_page_view", { p_page: "/izradi" })).error).not.toBeNull();
    expect((await owner.client.from("page_views_daily").select("views")).data ?? []).toEqual([]);
    expect((await admin.client.from("page_views_daily").select("views").eq("day", day)).data?.length).toBeGreaterThan(0);
  });
});

describe("kartica Memorijala na pregledu", () => {
  it("bilježi se jednom po spomenu, samo za vlastiti spomen", async () => {
    const id = await createDraft(owner.client, "Kartica");
    expect((await stranger.client.rpc("track_funnel", { p_name: "memorial_card_opened", p_memorial_id: id })).error).toBeNull();
    expect((await service.from("funnel_events").select("id").eq("memorial_id", id).eq("name", "memorial_card_opened")).data).toEqual([]);
    for (let attempt = 0; attempt < 2; attempt += 1) {
      expect((await owner.client.rpc("track_funnel", { p_name: "memorial_card_opened", p_memorial_id: id })).error).toBeNull();
    }
    expect((await service.from("funnel_events").select("id").eq("memorial_id", id).eq("name", "memorial_card_opened")).data).toHaveLength(1);
  });
});

describe("interni računi izvan lijevka", () => {
  // Događaji i tragovi testa dobivaju datum u dalekoj budućnosti, pa razdoblje „od tada" sadrži samo njih.
  const future = "2099-06-01T12:00:00Z";
  const since = "2099-01-01T00:00:00Z";
  const source = `test-${crypto.randomUUID().slice(0, 8)}`;
  const flowerIds: string[] = [];
  const listedEmail = `popis-${crypto.randomUUID().slice(0, 8)}@test.tragsape.local`;

  afterAll(async () => {
    await service.from("funnel_events").delete().gte("occurred_at", since);
    await service.from("meadow_flowers").delete().in("id", flowerIds);
    await service.from("admin_emails").delete().eq("email", listedEmail);
  });

  async function draftWithEvents(user: TestUser): Promise<string> {
    const { data: id, error } = await user.client.rpc("create_memorial_draft", { p_attribution: { iz: source } });
    expect(error).toBeNull();
    for (const name of ["draft_started", "step_review", "memorial_card_opened"]) {
      expect((await user.client.rpc("track_funnel", { p_name: name, p_memorial_id: id as string })).error).toBeNull();
    }
    expect((await service.from("funnel_events").update({ occurred_at: future }).eq("memorial_id", id as string).select("id")).error).toBeNull();
    return id as string;
  }

  it("koraci i izvori broje vanjskog vlasnika, a admina ne", async () => {
    await draftWithEvents(owner);
    await draftWithEvents(admin);
    // Bez isključenja u bazi stoje događaji oba računa.
    const all = await service.from("funnel_events").select("id", { count: "exact", head: true }).eq("name", "draft_started").gte("occurred_at", since);
    expect(all.count).toBe(2);

    const counts = await admin.client.rpc("admin_funnel_counts", { p_since: since });
    expect(counts.error).toBeNull();
    const byName = new Map((counts.data ?? []).map((row) => [row.name, Number(row.total)]));
    expect(byName.get("draft_started")).toBe(1);
    expect(byName.get("step_review")).toBe(1);
    expect(byName.get("memorial_card_opened")).toBe(1);

    const report = await admin.client.rpc("admin_attribution_report", { p_since: since });
    expect(report.error).toBeNull();
    const row = (report.data ?? []).find((item) => item.source === source);
    expect(Number(row?.drafts)).toBe(1);
  });

  it("obrisan adminov spomen se i dalje ne broji", async () => {
    // Brisanjem spomena događaj ostaje bez vlasnika (memorial_id = null); internost je zapisana pri upisu.
    const external = await draftWithEvents(owner);
    const internal = await draftWithEvents(admin);
    const marks = await service.from("funnel_events").select("memorial_id, internal").in("memorial_id", [external, internal]);
    expect((marks.data ?? []).filter((row) => row.memorial_id === external).every((row) => row.internal === false)).toBe(true);
    expect((marks.data ?? []).filter((row) => row.memorial_id === internal).every((row) => row.internal === true)).toBe(true);
    expect(marks.data).toHaveLength(6);

    const total = async (name: string) => {
      const counts = await admin.client.rpc("admin_funnel_counts", { p_since: since });
      expect(counts.error).toBeNull();
      return Number((counts.data ?? []).find((row) => row.name === name)?.total ?? 0);
    };
    const drafts = async () => {
      const report = await admin.client.rpc("admin_attribution_report", { p_since: since });
      expect(report.error).toBeNull();
      return Number((report.data ?? []).find((item) => item.source === source)?.drafts ?? 0);
    };
    const before = { total: await total("draft_started"), drafts: await drafts() };

    expect((await service.from("memorials").delete().eq("id", internal).select("id")).data).toHaveLength(1);
    const orphans = await service.from("funnel_events").select("id").is("memorial_id", null).eq("internal", true).gte("occurred_at", since);
    expect(orphans.data).toHaveLength(3);
    expect(await total("draft_started")).toBe(before.total);
    expect(await drafts()).toBe(before.drafts);

    // Obrisan spomen vanjskog vlasnika ostaje u zbroju.
    expect((await service.from("memorials").delete().eq("id", external).select("id")).data).toHaveLength(1);
    expect(await total("draft_started")).toBe(before.total);
  });

  it("obrisana narudžba internog računa se i dalje ne broji", async () => {
    const startOrder = async (userId: string) => {
      const order = await service.from("orders").insert({ subtotal_cents: 0, total_cents: 0, user_id: userId }).select("id").single();
      expect(order.error).toBeNull();
      expect((await service.rpc("track_checkout_started", { p_order_id: order.data!.id })).error).toBeNull();
      expect((await service.from("funnel_events").update({ occurred_at: future }).eq("order_id", order.data!.id).select("id")).data).toHaveLength(1);
      return order.data!.id;
    };
    const started = async () => {
      const counts = await admin.client.rpc("admin_funnel_counts", { p_since: since });
      expect(counts.error).toBeNull();
      return Number((counts.data ?? []).find((row) => row.name === "checkout_started")?.total ?? 0);
    };
    const before = await started();
    const orders = [await startOrder(owner.id), await startOrder(admin.id)];
    expect(await started()).toBe(before + 1);
    expect((await service.from("orders").delete().in("id", orders).select("id")).data).toHaveLength(2);
    expect(await started()).toBe(before + 1);
  });

  it("brojke lijevka vidi samo admin", async () => {
    expect((await owner.client.rpc("admin_funnel_counts", { p_since: since })).error?.message).toContain("forbidden");
    expect((await anonClient().rpc("admin_funnel_counts", { p_since: since })).error).not.toBeNull();
    // Pomoćne funkcije ne smiju otkrivati tko je admin.
    expect((await owner.client.rpc("is_internal_user" as never, { p_user_id: admin.id } as never)).error).not.toBeNull();
    expect((await owner.client.rpc("is_internal_email" as never, { p_email: admin.email } as never)).error).not.toBeNull();
  });

  it("tragovi na Livadi s adrese admina ili s popisa admina se ne broje", async () => {
    expect((await service.from("admin_emails").insert({ email: listedEmail })).error).toBeNull();
    const flower = (email: string) => ({
      name: "Test",
      species: "pas",
      petal: "teal",
      // Stanje bez broja i mjesta: trag se ne vidi i ne zauzima mjesto na livadi.
      status: "pending",
      number: null,
      email,
      consent_text: "test",
      created_at: future,
      email_confirmed_at: future,
    });
    const inserted = await service
      .from("meadow_flowers")
      .insert([flower(owner.email), flower(admin.email.toUpperCase()), flower(listedEmail)])
      .select("id");
    expect(inserted.error).toBeNull();
    flowerIds.push(...(inserted.data ?? []).map((row) => row.id));

    const meadow = await admin.client.rpc("admin_meadow_funnel", { p_since: since });
    expect(meadow.error).toBeNull();
    expect(meadow.data).toEqual({ trails: 1, confirmed: 1 });
  });
});
