import { describe, expect, it, vi } from "vitest";

/** Stalne javne stranice u sitemapu. Baza i predmemorija su zamijenjene. */

vi.mock("next/cache", () => ({ cacheLife: vi.fn(), cacheTag: vi.fn() }));
vi.mock("@/server/content/articles", () => ({ listPublishedArticleSlugs: async () => [], listPublishedArticles: async () => [] }));
vi.mock("@/server/supabase/anon", () => {
  const query: Record<string, unknown> = {};
  for (const name of ["select", "eq", "not", "order"]) query[name] = () => query;
  query.range = async () => ({ data: [], error: null });
  return { createAnonClient: () => ({ from: () => query }) };
});

const { default: sitemap } = await import("@/app/sitemap");

describe("sitemap", () => {
  it("ima prodajne stranice, a nema /popust ni stranica s kodovima", async () => {
    const paths = (await sitemap()).map((entry) => new URL(entry.url).pathname);
    for (const path of ["/", "/livada", "/cjenik", "/poklon", "/pokazi-ljubimca", "/donacije", "/o-nama"]) {
      expect(paths, path).toContain(path);
    }
    expect(paths).not.toContain("/popust");
    // Obrazac, pojedine fotografije i stranice s ključem nisu za tražilice.
    expect(paths.filter((path) => path.startsWith("/pokazi-ljubimca"))).toEqual(["/pokazi-ljubimca"]);
    expect(paths.some((path) => path.startsWith("/poklon/"))).toBe(false);
  });
});
