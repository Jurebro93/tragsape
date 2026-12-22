import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Viewer } from "@/server/auth";
import type { Client } from "./helpers/supabase";

/**
 * Pristup spomenu: putanja koju vlasnik smije dijeliti za svaku vidljivost, i kvar baze, koji se ne smije
 * spremiti u predmemoriju kao „spomen ne postoji”.
 */

const session: { viewer: Viewer | null; client: Client | null; anon: Client | null } = { viewer: null, client: null, anon: null };

vi.mock("next/cache", () => ({ cacheLife: vi.fn(), cacheTag: vi.fn() }));
vi.mock("@/server/auth", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/server/auth")>()),
  getViewer: vi.fn(async () => session.viewer),
}));
vi.mock("@/server/supabase/session", () => ({ createSessionClient: async () => session.client }));
vi.mock("@/server/supabase/anon", async () => {
  const { anonClient } = await import("./helpers/supabase");
  return { createAnonClient: (options: { shareKey?: string } = {}) => session.anon ?? anonClient(options.shareKey) };
});

import { cacheLife } from "next/cache";
import { getMemberMemorialBySlug, getPublicMemorialBySlug, getSharePath } from "@/server/memorials/access";
import { publishedMemorial, type TestMemorial } from "./helpers/public-routes";
import { adminClient, anonClient, cleanupUsers, createAnonymousUser, createDraft, createUser, type TestUser } from "./helpers/supabase";

const admin = adminClient();
let owner: TestUser;
let stranger: TestUser;
let open: TestMemorial;
let unlisted: TestMemorial;
let closed: TestMemorial;

function as(user: { id: string; email?: string; client: Client }, isAnonymous = false) {
  session.viewer = { id: user.id, email: user.email ?? null, isAnonymous };
  session.client = user.client;
}

beforeAll(async () => {
  owner = await createUser("dijeljenje-vlasnik");
  stranger = await createUser("dijeljenje-stranac");
  open = await publishedMemorial(owner, "public");
  unlisted = await publishedMemorial(owner, "unlisted");
  closed = await publishedMemorial(owner, "private");
});

beforeEach(() => {
  session.anon = null;
  vi.mocked(cacheLife).mockClear();
  as(owner);
});

afterAll(async () => {
  await cleanupUsers();
});

describe("putanja za dijeljenje na stranici spomena", () => {
  const pathOf = async (slug: string) => getSharePath((await getMemberMemorialBySlug(slug))!.memorial);

  it("vlasnik spomena „samo s poveznicom” dijeli adresu s ključem, koja se drugima stvarno otvara", async () => {
    const path = await pathOf(unlisted.slug);
    expect(path).toBe(`/s/${unlisted.shareKey}`);
    const key = path!.slice("/s/".length);
    expect((await anonClient(key).from("memorials").select("id").eq("id", unlisted.id)).data).toEqual([{ id: unlisted.id }]);
    // Adresa koju vlasnik ima u pregledniku drugima ne postoji.
    expect(await getPublicMemorialBySlug(unlisted.slug)).toBeNull();
  });

  it("isto vrijedi za vlasnika koji adresu još nije potvrdio", async () => {
    const anonymous = await createAnonymousUser();
    const id = await createDraft(anonymous.client, "Nepotvrđeni");
    await admin.from("memorials").update({ tier: "memorial", status: "published", visibility: "unlisted" }).eq("id", id);
    const { data } = await admin.from("memorials").select("slug, share_key").eq("id", id).single();
    as(anonymous, true);
    expect(await pathOf(data!.slug)).toBe(`/s/${data!.share_key}`);
  });

  it("javni spomen dijeli se javnom adresom, a privatni i nacrt nikako", async () => {
    expect(await pathOf(open.slug)).toBe(`/spomen/${open.slug}`);
    expect(await pathOf(closed.slug)).toBeNull();
    expect(await getSharePath({ id: open.id, slug: open.slug, status: "draft", visibility: "public" })).toBeNull();
  });

  it("tko nije član ne dobiva ključ", async () => {
    as(stranger);
    expect(await getMemberMemorialBySlug(unlisted.slug)).toBeNull();
    expect(await getSharePath({ id: unlisted.id, slug: unlisted.slug, status: "published", visibility: "unlisted" })).toBeNull();
  });
});

describe("kvar baze pri čitanju javnog spomena", () => {
  /** Klijent koji za zadane tablice vraća grešku, kao supabase-js pri prekidu veze, a ostalo čita stvarno. */
  function failing(tables: string[]): Client {
    const real = anonClient();
    const broken = {
      then: (resolve: (value: unknown) => unknown) => resolve({ data: null, error: { message: "baza ne odgovara" } }),
    } as Record<string, unknown>;
    for (const method of ["select", "eq", "gt", "order", "limit", "maybeSingle"]) {
      broken[method] = () => broken;
    }
    return { from: (table: string) => (tables.includes(table) ? broken : real.from(table as "memorials")) } as unknown as Client;
  }

  it("greška se baca umjesto da se zapamti kao nepostojeći spomen ili spomen bez sadržaja", async () => {
    for (const table of ["memorials", "memorial_photos", "timeline_events", "letters", "guestbook_entries", "gestures"]) {
      session.anon = failing([table]);
      await expect(getPublicMemorialBySlug(open.slug), table).rejects.toThrow("baza ne odgovara");
    }
  });

  it("postojeći spomen pamti se satima, a nepostojeći samo minutama", async () => {
    expect(await getPublicMemorialBySlug(open.slug)).not.toBeNull();
    expect(vi.mocked(cacheLife).mock.calls).toEqual([["hours"]]);
    vi.mocked(cacheLife).mockClear();
    expect(await getPublicMemorialBySlug("nema-ga-ovdje")).toBeNull();
    expect(vi.mocked(cacheLife).mock.calls).toEqual([["minutes"]]);
  });
});
