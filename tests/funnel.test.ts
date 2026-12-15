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
    expect((await service.rpc("count_page_view", { p_page: "/admin" })).error).not.toBeNull();
    expect((await anonClient().rpc("count_page_view", { p_page: "/izradi" })).error).not.toBeNull();
    expect((await owner.client.rpc("count_page_view", { p_page: "/izradi" })).error).not.toBeNull();
    expect((await owner.client.from("page_views_daily").select("views")).data ?? []).toEqual([]);
    expect((await admin.client.from("page_views_daily").select("views").eq("day", day)).data?.length).toBeGreaterThan(0);
  });
});
