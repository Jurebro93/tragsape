import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Slika za dijeljenje /kartica/{slug}/{format}: crta se i sprema samo za javan, objavljen spomen, nosi
 * oznake tog spomena (pa je promjena vidljivosti ili fotografije odmah briše) i ima ograničenje učestalosti.
 * Iste oznake i ista predmemorija vrijede za slike uz poveznicu i za samu stranicu spomena.
 */

const mocks = vi.hoisted(() => ({ cacheTag: vi.fn(), cacheLife: vi.fn(), revalidateTag: vi.fn(), drawn: vi.fn() }));

vi.mock("next/cache", () => ({ cacheTag: mocks.cacheTag, cacheLife: mocks.cacheLife, revalidateTag: mocks.revalidateTag }));
vi.mock("next/og", () => ({
  ImageResponse: class extends Response {
    constructor() {
      mocks.drawn();
      super("slika");
    }
  },
}));

import { createDefaultCacheHandler } from "next/dist/server/lib/cache-handlers/default";
import { GET } from "@/app/kartica/[slug]/[format]/route";
import ShareImage from "@/app/spomen/[slug]/opengraph-image";
import { revalidateOrderTags } from "@/server/checkout/after-payment";
import { getPublicMemorialBySlug } from "@/server/memorials/access";
import { dailyIpHash } from "@/server/public/visitor";
import { publishedMemorial, randomIp, spendRateLimit, type TestMemorial } from "./helpers/public-routes";
import { adminClient, cleanupUsers, createUser, type TestUser } from "./helpers/supabase";

const admin = adminClient();
let owner: TestUser;
let open: TestMemorial;

function card(slug: string, format = "story", headers: Record<string, string> = {}) {
  return GET(new Request(`http://localhost/kartica/${slug}/${format}`, { headers: { "x-forwarded-for": randomIp(), ...headers } }), {
    params: Promise.resolve({ slug, format }),
  });
}

const shareImage = (slug: string) => ShareImage({ params: Promise.resolve({ slug }) });
const tags = () => mocks.cacheTag.mock.calls.flat();

beforeAll(async () => {
  process.env.HASH_SECRET ??= "testna-tajna-za-sazetke";
  owner = await createUser("kartica-vlasnik");
  open = await publishedMemorial(owner, "public");
});

beforeEach(() => {
  vi.clearAllMocks();
});

afterAll(async () => {
  await cleanupUsers();
});

describe("/kartica: javni spomen", () => {
  it("slika nosi oznake spomena, a preglednik je mora provjeriti prije ponovne upotrebe", async () => {
    for (const format of ["story", "objava"]) {
      const response = await card(open.slug, format);
      expect(response.status).toBe(200);
      expect(response.headers.get("content-type")).toBe("image/png");
      expect(response.headers.get("cache-control")).toBe("no-cache");
      expect(await response.text()).toBe("slika");
    }
    expect(tags()).toEqual(expect.arrayContaining([`memorial:${open.id}`, `memorial-slug:${open.slug}`]));
    expect(mocks.cacheLife).toHaveBeenLastCalledWith("hours");
  });

  it("nepromijenjena slika ne šalje se ponovno", async () => {
    const etag = (await card(open.slug)).headers.get("etag");
    expect(etag).toMatch(/^"[0-9a-f]{32}"$/);
    const again = await card(open.slug, "story", { "if-none-match": etag as string });
    expect(again.status).toBe(304);
    expect(await again.text()).toBe("");
  });

  it("kartica bez fotografije koju trenutačno nije moguće pročitati ne ostaje dugo spremljena", async () => {
    const memorial = await publishedMemorial(owner, "public", "Bez datoteke");
    const id = crypto.randomUUID();
    const added = await admin
      .from("memorial_photos")
      .insert({ id, memorial_id: memorial.id, storage_path: `${memorial.id}/${id}`, created_by: owner.id });
    expect(added.error).toBeNull();
    expect((await card(memorial.slug)).status).toBe(200);
    expect(mocks.cacheLife).toHaveBeenLastCalledWith("seconds");
  });

  it("slika uz poveznicu dolazi iz iste predmemorije", async () => {
    const response = await shareImage(open.slug);
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("image/png");
    expect(response.headers.get("etag")).toMatch(/^"[0-9a-f]{32}"$/);
    expect(tags()).toEqual(expect.arrayContaining([`memorial:${open.id}`, `memorial-slug:${open.slug}`]));
  });

  it("nepoznat oblik slike daje 404", async () => {
    expect((await card(open.slug, "og")).status).toBe(404);
    expect(mocks.drawn).not.toHaveBeenCalled();
  });
});

describe("/kartica: privatnost", () => {
  it("nejavan, skriven i povučen spomen ne crta se, ne sprema i daje prazan 404, i kad je prije toga bio javan", async () => {
    const changes: Array<[string, (memorial: TestMemorial) => PromiseLike<{ error: unknown }>]> = [
      ["unlisted", (memorial) => owner.client.rpc("set_memorial_visibility", { p_id: memorial.id, p_visibility: "unlisted" })],
      ["private", (memorial) => owner.client.rpc("set_memorial_visibility", { p_id: memorial.id, p_visibility: "private" })],
      ["povučen", (memorial) => owner.client.rpc("unpublish_memorial", { p_id: memorial.id })],
      ["skriven", (memorial) => admin.from("memorials").update({ status: "hidden" }).eq("id", memorial.id)],
    ];
    for (const [name, change] of changes) {
      const memorial = await publishedMemorial(owner, "public", "Tiho");
      expect((await admin.from("memorials").update({ tier: "memorial" }).eq("id", memorial.id)).error).toBeNull();
      expect((await card(memorial.slug)).status, name).toBe(200);
      expect((await change(memorial)).error, name).toBeNull();

      vi.clearAllMocks();
      const response = await card(memorial.slug);
      expect(response.status, name).toBe(404);
      expect(await response.text(), name).toBe("");
      expect(response.headers.get("etag"), name).toBeNull();
      expect((await shareImage(memorial.slug)).status, name).toBe(404);
      expect(mocks.drawn, name).not.toHaveBeenCalled();
      // U predmemoriju ide samo „nema javnog spomena” pod adresom, bez ičega iz spomena.
      expect(new Set(tags()), name).toEqual(new Set([`memorial-slug:${memorial.slug}`, "livada"]));
    }
  });

  it.each([
    ["sliku", () => card(open.slug)],
    ["stranicu", () => getPublicMemorialBySlug(open.slug)],
  ])("kupnja koja spomen učini nejavnim trajno briše spremljenu %s, i kad nakon nje netko zapali svijeću", async (_name, load) => {
    expect(await load()).toBeTruthy();
    // Ista predmemorija koju Next koristi na poslužitelju, s oznakama koje je zapis stvarno dobio. Next vrijeme
    // brisanja zaokružuje na milisekundu, pa su koraci razmaknuti.
    const pause = () => new Promise((resolve) => setTimeout(resolve, 5));
    const cache = createDefaultCacheHandler(1_000_000);
    await pause();
    const entry = { value: new Response("zapis").body as ReadableStream<Uint8Array>, tags: tags(), stale: 300, expire: 86_400, revalidate: 3_600 };
    await cache.set("zapis", Promise.resolve({ ...entry, timestamp: performance.timeOrigin + performance.now() }));
    expect(await cache.get("zapis", [])).toBeDefined();
    await pause();

    revalidateOrderTags({ status: "fulfilled", memorialIds: [open.id], gifts: [], issues: [] });
    for (const [tag, profile] of mocks.revalidateTag.mock.calls) {
      await cache.updateTags([tag], { expire: profile === "max" ? 31_536_000 : profile.expire });
    }
    // Svijeća (`/api/svijece`) osvježava spomen s "max"; to samo po sebi poništi ranije brisanje iste oznake.
    await cache.updateTags([`memorial:${open.id}`], { expire: 31_536_000 });
    await pause();
    expect(await cache.get("zapis", [])).toBeUndefined();
  });
});

describe("/kartica: ograničenje učestalosti", () => {
  it("nakon 40 slika u 10 minuta ista adresa dobiva 429 bez crtanja", async () => {
    const ip = randomIp();
    const headers = { "x-forwarded-for": ip };
    await spendRateLimit(`kartica:${dailyIpHash(new Request("http://localhost/", { headers }))}`, 40, 600);
    const response = await card(open.slug, "story", headers);
    expect(response.status).toBe(429);
    expect(mocks.drawn).not.toHaveBeenCalled();
    expect((await card(open.slug)).status).toBe(200);
  });
});
