import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  buildFunnel,
  compareSources,
  rangeTotal,
  readDayCounts,
  readPeriodDetails,
  type DayCounts,
  type Metric,
  type PeriodDetails,
} from "@/lib/statistics";
import { zagrebDay } from "@/lib/time";
import type { Json } from "@/server/supabase/database.types";
import { adminClient, anonClient, cleanupUsers, createDraft, createUser, type Client, type TestUser } from "./helpers/supabase";

/**
 * Statistika u bazi. Svi podaci testa su u 2003. godini, a svaki test ima svoj mjesec, pa ih ne dodiruju ni
 * drugi testovi ni stvarni podaci u lokalnoj bazi.
 */

const service = adminClient();
const run = crypto.randomUUID().slice(0, 8);
let owner: TestUser;
let admin: TestUser;
const orderIds: string[] = [];
const articleIds: string[] = [];

beforeAll(async () => {
  [owner, admin] = await Promise.all([createUser("stat-vlasnik"), createUser("stat-admin")]);
  expect((await service.from("profiles").update({ role: "admin" }).eq("id", admin.id).select("id")).error).toBeNull();
});

afterAll(async () => {
  await service.from("funnel_events").delete().lt("occurred_at", "2004-01-01");
  await service.from("page_views_daily").delete().lt("day", "2004-01-01");
  await service.from("meadow_flowers").delete().lt("created_at", "2004-01-01");
  await service.from("newsletter_subscribers").delete().like("email", `stat-${run}%`);
  await service.from("orders").delete().in("id", orderIds);
  await service.from("articles").delete().in("id", articleIds);
  await cleanupUsers();
});

async function ok<T extends { error: unknown }>(result: PromiseLike<T>): Promise<T> {
  const value = await result;
  expect(value.error).toBeNull();
  return value;
}

async function days(from: string, to: string, client: Client = admin.client): Promise<DayCounts> {
  return readDayCounts((await ok(client.rpc("admin_statistics_days", { p_from: from, p_to: to }))).data as never);
}

async function period(from: string, to: string): Promise<PeriodDetails> {
  return readPeriodDetails((await ok(admin.client.rpc("admin_statistics_period", { p_from: from, p_to: to }))).data as never);
}

const on = (counts: DayCounts, metric: Metric, day: string) => rangeTotal(counts, metric, { from: day, to: day });

/** Događaj lijevka bez spomena, kakav ostane iza obrisanog nacrta. */
const event = (at: string, name = "draft_started", extra: { attribution?: Json; memorial_id?: string; internal?: boolean } = {}) =>
  ok(service.from("funnel_events").insert({ name, occurred_at: at, ...extra }));

async function memorial(user: TestUser, values: { published_at?: string; attribution?: Json } = {}): Promise<string> {
  const id = await createDraft(user.client, "Statistika");
  if (Object.keys(values).length > 0) {
    // Spomen ostaje nacrt (kao povučen nakon objave), da test ništa ne stavi na Livadu.
    await ok(service.from("memorials").update(values).eq("id", id));
  }
  return id;
}

async function paidOrder(values: { paid_at: string; total: number; email?: string; user_id?: string; attribution?: Json }): Promise<string> {
  const { data } = await ok(
    service
      .from("orders")
      .insert({
        status: "paid",
        paid_at: values.paid_at,
        subtotal_cents: values.total,
        total_cents: values.total,
        email: values.email ?? `stat-${run}@test.tragsape.local`,
        user_id: values.user_id,
        attribution: values.attribution,
      })
      .select("id")
      .single(),
  );
  orderIds.push(data!.id);
  return data!.id;
}

describe("tko smije čitati", () => {
  it("samo admin; vlasnik spomena i posjetitelj su odbijeni", async () => {
    for (const name of ["admin_statistics_days", "admin_statistics_period"] as const) {
      expect((await owner.client.rpc(name, { p_from: "2003-01-01", p_to: "2003-01-02" })).error?.message).toContain("forbidden");
      expect((await anonClient().rpc(name, { p_from: "2003-01-01", p_to: "2003-01-02" })).error).not.toBeNull();
      expect((await admin.client.rpc(name, { p_from: "2003-01-01", p_to: "2003-01-02" })).error).toBeNull();
      for (const [from, to] of [["2003-01-02", "2003-01-01"], ["2000-01-01", "2003-01-01"]]) {
        expect((await admin.client.rpc(name, { p_from: from, p_to: to })).error?.message).toContain("invalid_range");
      }
    }
  });

  it("pomoćne funkcije ne otkrivaju tko je interni, a brojač članaka zove samo poslužitelj", async () => {
    for (const client of [owner.client, admin.client, anonClient()]) {
      expect((await client.rpc("internal_user_ids")).error).not.toBeNull();
      expect((await client.rpc("internal_email_list")).error).not.toBeNull();
      expect((await client.rpc("count_article_view", { p_slug: "bilo-sto" })).error).not.toBeNull();
    }
    expect((await owner.client.from("article_views_daily").select("views")).data ?? []).toEqual([]);
    expect((await owner.client.from("article_views_daily").insert({ day: "2003-01-01", article_id: crypto.randomUUID() })).error).not.toBeNull();
  });

  it("skup internih računa slaže se s provjerom pojedinog računa", async () => {
    const ids = (await ok(service.rpc("internal_user_ids"))).data ?? [];
    expect([ids.includes(admin.id), ids.includes(owner.id)]).toEqual([true, false]);
    const emails = (await ok(service.rpc("internal_email_list"))).data ?? [];
    expect([emails.includes(admin.email.toLowerCase()), emails.includes(owner.email.toLowerCase())]).toEqual([true, false]);
  });

  it("račun za probe ispada iz statistike i s ploče, a ne dobiva admin prava", async () => {
    const tester = await createUser("stat-proba");
    await memorial(tester);
    const order = { paid_at: "2003-11-12T12:00:00Z", total: 1900, user_id: tester.id, email: tester.email };
    await paidOrder(order);
    const board = async () =>
      ((await ok(admin.client.rpc("admin_dashboard", { p_since: "2003-01-01T00:00:00Z" }))).data ?? {}) as {
        sales: { orders: number; revenueCents: number };
      };
    const before = await board();
    expect(on(await days("2003-11-12", "2003-11-12"), "revenue", "2003-11-12")).toBe(1900);

    await ok(service.from("internal_accounts").insert({ user_id: tester.id, note: "proba" }));
    expect(on(await days("2003-11-12", "2003-11-12"), "revenue", "2003-11-12")).toBe(0);
    const after = await board();
    expect(before.sales.orders - after.sales.orders).toBeGreaterThanOrEqual(1);
    expect((await service.rpc("is_internal_user", { p_user_id: tester.id })).data).toBe(true);
    expect((await service.rpc("is_internal_email", { p_email: tester.email.toUpperCase() })).data).toBe(true);
    // Nema admin prava i ne može se sam upisati ni ispisati.
    expect((await tester.client.rpc("admin_dashboard", { p_since: "2003-01-01T00:00:00Z" })).error?.message).toContain("forbidden");
    expect((await tester.client.from("internal_accounts").select("user_id")).data ?? []).toEqual([]);
    expect((await owner.client.from("internal_accounts").insert({ user_id: owner.id })).error).not.toBeNull();
  });
});

describe("zagrebački dan", () => {
  it("događaj oko ponoći pripada danu u Zagrebu, zimi i ljeti", async () => {
    await event("2003-01-15T22:59:59Z");
    await event("2003-01-15T23:00:00Z");
    await event("2003-01-16T22:59:59Z");
    await event("2003-07-15T21:59:59Z");
    await event("2003-07-15T22:00:00Z");
    const winter = await days("2003-01-01", "2003-01-31");
    expect(["2003-01-14", "2003-01-15", "2003-01-16", "2003-01-17"].map((day) => on(winter, "started", day))).toEqual([0, 1, 2, 0]);
    const summer = await days("2003-07-01", "2003-07-31");
    expect(["2003-07-15", "2003-07-16"].map((day) => on(summer, "started", day))).toEqual([1, 1]);
    // Rub razdoblja: isti događaji, samo jedan dan.
    expect(rangeTotal(await days("2003-01-16", "2003-01-16"), "started", { from: "2003-01-01", to: "2003-01-31" })).toBe(2);
  });

  it("dan s pomakom sata ima svih svojih 23, odnosno 25 sati", async () => {
    // 30. 3. 2003.: od 23:00 UTC prethodnog dana do 22:00 UTC.
    for (const at of ["2003-03-29T22:59:59Z", "2003-03-29T23:00:00Z", "2003-03-30T00:59:59Z", "2003-03-30T21:59:59Z", "2003-03-30T22:00:00Z"]) {
      await event(at);
    }
    const spring = await days("2003-03-29", "2003-03-31");
    expect(["2003-03-29", "2003-03-30", "2003-03-31"].map((day) => on(spring, "started", day))).toEqual([1, 3, 1]);
    // 26. 10. 2003.: od 22:00 UTC prethodnog dana do 23:00 UTC.
    for (const at of ["2003-10-25T21:59:59Z", "2003-10-25T22:00:00Z", "2003-10-26T00:30:00Z", "2003-10-26T01:30:00Z", "2003-10-26T22:59:59Z", "2003-10-26T23:00:00Z"]) {
      await event(at);
    }
    const autumn = await days("2003-10-25", "2003-10-27");
    expect(["2003-10-25", "2003-10-26", "2003-10-27"].map((day) => on(autumn, "started", day))).toEqual([1, 4, 1]);
    expect(rangeTotal(await days("2003-10-26", "2003-10-26"), "started", { from: "2003-10-26", to: "2003-10-26" })).toBe(4);
  });
});

describe("novac", () => {
  it("narudžba s vraćenim novcem ne ulazi u plaćene ni u prihod, a povrat piše na dan povrata", async () => {
    await paidOrder({ paid_at: "2003-02-10T10:00:00Z", total: 2900 });
    await paidOrder({ paid_at: "2003-02-10T11:00:00Z", total: 0 });
    const refunded = await paidOrder({ paid_at: "2003-02-10T12:00:00Z", total: 4900 });
    const before = await days("2003-02-01", "2003-02-28");
    expect([on(before, "orders", "2003-02-10"), on(before, "revenue", "2003-02-10"), on(before, "orders_free", "2003-02-10")]).toEqual([3, 7800, 1]);

    expect((await ok(service.rpc("refund_order", { p_order_id: refunded }))).data).toMatchObject({ status: "refunded" });
    await ok(service.from("orders").update({ refunded_at: "2003-02-20T10:00:00Z" }).eq("id", refunded));
    const after = await days("2003-02-01", "2003-02-28");
    expect([on(after, "orders", "2003-02-10"), on(after, "revenue", "2003-02-10")]).toEqual([2, 2900]);
    expect([on(after, "refunds", "2003-02-20"), on(after, "refund_cents", "2003-02-20"), on(after, "refunds", "2003-02-10")]).toEqual([1, 4900, 0]);
    // Isti iznos u izvorima.
    expect((await period("2003-02-01", "2003-02-28")).sources).toEqual([
      { iz: null, source: null, medium: null, campaign: null, started: 0, published: 0, orders: 2, revenue: 2900 },
    ]);
  });
});

describe("interni računi", () => {
  it("spomeni, tragovi, svijeće, poruke, narudžbe i prijave admina se ne broje", async () => {
    const at = "2003-04-10T10:00:00Z";
    const [mine, theirs] = [await memorial(admin, { published_at: at }), await memorial(owner, { published_at: at })];
    for (const id of [mine, theirs]) {
      await event(at, "draft_started", { memorial_id: id });
      await ok(service.from("candles").insert([
        { memorial_id: id, day: "2003-04-10", visitor_hash: `a-${run}` },
        { memorial_id: id, day: "2003-04-10", visitor_hash: `b-${run}` },
        { memorial_id: id, day: "2003-04-11", visitor_hash: `c-${run}` },
      ]));
      await ok(service.from("guestbook_entries").insert({ memorial_id: id, author_name: "Test", body: "Test", created_at: at }));
    }
    // Događaj zabilježen kao interni ostaje izvan zbroja i kad mu spomena više nema.
    await event(at, "draft_started", { internal: true });
    await event(at, "published_free", { internal: true });
    await paidOrder({ paid_at: at, total: 2900, email: admin.email.toUpperCase() });
    await paidOrder({ paid_at: at, total: 2900, user_id: admin.id });
    await paidOrder({ paid_at: at, total: 1500, user_id: owner.id });
    const flower = (email: string) => ({
      name: "Test", species: "pas", petal: "teal", status: "pending", number: null, email, consent_text: "test", created_at: at, email_confirmed_at: at,
    });
    await ok(service.from("meadow_flowers").insert([flower(admin.email), flower(`stat-${run}@test.tragsape.local`)]));
    // Ista adresa potvrđena još jednom idućeg dana: broji se samo prva potvrda.
    await ok(service.from("meadow_flowers").insert({ ...flower(`STAT-${run}@test.tragsape.local`), email_confirmed_at: "2003-04-11T10:00:00Z" }));
    await ok(service.from("newsletter_subscribers").insert({ email: `stat-${run}-n@test.tragsape.local`, consent_text: "test", status: "confirmed", confirmed_at: at }));

    const counts = await days("2003-04-01", "2003-04-30");
    const day = (metric: Metric) => on(counts, metric, "2003-04-10");
    expect({
      started: day("started"),
      published: day("published"),
      trails: day("trails"),
      emails: day("emails"),
      candles: day("candles"),
      visitors: day("candle_visitors"),
      messages: day("messages"),
      orders: day("orders"),
      revenue: day("revenue"),
      newsletter: day("newsletter"),
    }).toEqual({ started: 1, published: 1, trails: 2, emails: 1, candles: 2, visitors: 2, messages: 1, orders: 1, revenue: 1500, newsletter: 1 });
    expect([on(counts, "candles", "2003-04-11"), on(counts, "emails", "2003-04-11")]).toEqual([1, 0]);
    expect((await period("2003-04-01", "2003-04-30")).life.litMemorials).toBe(1);
    // Spomen koji je interni račun započeo ostaje interan i kad mu se uloga poslije oduzme.
    await ok(service.from("funnel_events").update({ internal: true }).eq("memorial_id", theirs).eq("name", "draft_started"));
    expect(on(await days("2003-04-01", "2003-04-30"), "published", "2003-04-10")).toBe(0);
  });

  it("isti posjetitelj na dva spomena istog dana je jedan, a idućeg dana opet se broji", async () => {
    const [first, second] = [await memorial(owner), await memorial(owner)];
    await ok(service.from("candles").insert([
      { memorial_id: first, day: "2003-05-05", visitor_hash: `x-${run}` },
      { memorial_id: second, day: "2003-05-05", visitor_hash: `x-${run}` },
      { memorial_id: first, day: "2003-05-06", visitor_hash: `y-${run}` },
    ]));
    const counts = await days("2003-05-01", "2003-05-31");
    const may = { from: "2003-05-01", to: "2003-05-31" };
    expect([rangeTotal(counts, "candles", may), rangeTotal(counts, "candle_visitors", may)]).toEqual([3, 2]);
    expect((await period("2003-05-01", "2003-05-31")).life.litMemorials).toBe(2);
  });
});

describe("izvori i lijevak", () => {
  it("zbroj izvora jednak je brojkama po danu, a kupnja bez vlastite oznake uzima izvor spomena", async () => {
    const facebook = { utm_source: "facebook", utm_medium: "cpc", utm_campaign: "sok" };
    const id = await memorial(owner, { published_at: "2003-06-11T10:00:00Z", attribution: facebook });
    await event("2003-06-10T10:00:00Z", "draft_started", { memorial_id: id, attribution: facebook });
    await event("2003-06-10T11:00:00Z", "draft_started", { attribution: { iz: "livada" } });
    await event("2003-06-10T12:00:00Z");
    // Naplata spomena narudžbi upisuje JSON null: izvor se tada čita sa spomena.
    const order = await paidOrder({ paid_at: "2003-06-12T10:00:00Z", total: 2900 });
    await ok(service.from("order_lines").insert({ order_id: order, kind: "memorial", product_key: "memorial", memorial_id: id, unit_amount_cents: 2900, total_cents: 2900 }));

    const { sources } = await period("2003-06-01", "2003-06-30");
    const rows = compareSources(sources, null);
    expect(rows.map((row) => [row.channel, row.started, row.published, row.orders, row.revenue])).toEqual([
      ["facebook", 1, 1, 1, 2900],
      ["meadow", 1, 0, 0, 0],
      ["unknown", 1, 0, 0, 0],
    ]);
    expect(rows[0].campaigns[0]).toMatchObject({ campaign: "sok", paid: true });
    const counts = await days("2003-06-01", "2003-06-30");
    const june = { from: "2003-06-01", to: "2003-06-30" };
    for (const metric of ["started", "published", "orders", "revenue"] as const) {
      expect([metric, rows.reduce((sum, row) => sum + row[metric], 0)]).toEqual([metric, rangeTotal(counts, metric, june)]);
    }
  });

  it("lijevak prati spomene započete u razdoblju, od prvog cijelog dana sa svim koracima", async () => {
    // Otvaranja i novi koraci bilježe se od 5. 8.; raniji nacrt ne ulazi u lijevak.
    await ok(service.from("page_views_daily").insert([
      { day: "2003-08-05", page: "/izradi", views: 7 },
      { day: "2003-08-06", page: "/izradi", views: 30 },
    ]));
    await event("2003-08-04T10:00:00Z");
    // Vlastiti račun, jer jedan vlasnik smije imati najviše pet nacrta.
    const user = await createUser("stat-lijevak");
    const [published, stopped, early] = [await memorial(user, { published_at: "2003-08-07T10:00:00Z" }), await memorial(user), await memorial(user)];
    await event("2003-08-05T10:00:00Z", "photo_added", { memorial_id: early });
    for (const [id, names] of [[published, ["draft_started", "photo_added", "step_review"]], [stopped, ["draft_started", "photo_added"]]] as const) {
      for (const name of names) {
        await event("2003-08-06T10:00:00Z", name, { memorial_id: id });
      }
    }
    // Korak napravljen nakon razdoblja ne pripada ovom razdoblju; spomen započet prije njega nije u lijevku.
    await event("2003-08-20T10:00:00Z", "step_review", { memorial_id: stopped });
    await event("2003-08-06T10:00:00Z", "step_review", { memorial_id: early });
    // Fotografija je preskočena, ali je spomen stigao do pregleda: nije stao kod fotografije.
    const skipped = await memorial(user);
    await event("2003-08-06T11:00:00Z", "draft_started", { memorial_id: skipped });
    await event("2003-08-06T11:05:00Z", "step_review", { memorial_id: skipped });
    const details = await period("2003-08-01", "2003-08-10");
    expect(details.funnelFrom).toBe("2003-08-06");
    const counts = await days("2003-08-01", "2003-08-10");
    const funnel = buildFunnel(details.funnelFrom, rangeTotal(counts, "views:/izradi", { from: "2003-08-06", to: "2003-08-10" }), details.funnel);
    expect(funnel.stages.map((stage) => stage.count)).toEqual([30, 3, 3, 2, 1]);
    expect(funnel.withPhoto).toBe(2);
    // Obrisan nacrt ostavlja nepovezane događaje: koraka ne može biti više od započetih spomena.
    await event("2003-08-08T10:00:00Z");
    for (const at of ["2003-08-08T10:01:00Z", "2003-08-08T10:02:00Z", "2003-08-08T10:03:00Z"]) {
      await event(at, "photo_added");
    }
    const [withDeleted] = (await period("2003-08-01", "2003-08-10")).funnel;
    expect([withDeleted.started, withDeleted.photo, withDeleted.withPhoto, withDeleted.review, withDeleted.done]).toEqual([4, 4, 3, 2, 1]);
    // Razdoblje prije prvog cijelog dana mjerenja nema lijevka.
    expect((await period("2003-07-20", "2003-08-05")).funnelFrom).toBeNull();
  });
});

describe("brojač skupina i članaka", () => {
  it("članak ulazi u zbroj Vodiča i u svoj zbroj; nepostojeći i neobjavljeni se ne broje", async () => {
    const day = zagrebDay();
    const now = new Date().toISOString();
    const article = (suffix: string, status: string) => ({
      slug: `stat-${run}-${suffix}`, title: `Statistika ${suffix}`, cluster: "tugovanje", status, owner_approved_at: now, published_at: now,
    });
    const { data } = await ok(service.from("articles").insert([article("objavljen", "published"), article("nacrt", "draft")]).select("id, slug"));
    const ids: Record<string, string> = Object.fromEntries((data ?? []).map((row) => [row.slug.split("-").at(-1) ?? "", row.id]));
    articleIds.push(...Object.values(ids));
    const guide = async () => (await service.from("page_views_daily").select("views").eq("day", day).eq("page", "/vodic").maybeSingle()).data?.views ?? 0;
    const before = await guide();
    for (const slug of [`stat-${run}-objavljen`, `stat-${run}-objavljen`, `stat-${run}-nacrt`, `stat-${run}-nema-ga`]) {
      await ok(service.rpc("count_article_view", { p_slug: slug }));
    }
    expect((await guide()) - before).toBe(2);
    const { data: rows } = await ok(admin.client.from("article_views_daily").select("article_id, day, views").in("article_id", articleIds));
    expect(rows).toEqual([{ article_id: ids.objavljen, day, views: 2 }]);
    expect((await period(day, day)).articles.find((row) => row.slug === `stat-${run}-objavljen`)?.views).toBe(2);
    for (const page of ["/vodic", "/imenik", "/spomen"]) {
      await ok(service.rpc("count_page_view", { p_page: page }));
    }
    expect((await service.rpc("count_page_view", { p_page: "/spomen/medo" })).error).not.toBeNull();
  });
});
