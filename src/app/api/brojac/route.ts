import { NextResponse } from "next/server";
import { HUBS } from "@/lib/content/hubs";
import { isValidSlug } from "@/lib/content/slug";
import { COUNTED_SECTIONS, isCountedPage, isKnownBot } from "@/lib/counted-pages";
import { getViewer } from "@/server/auth";
import { dailyIpHash, withinRateLimit } from "@/server/public/visitor";
import { createAdminClient } from "@/server/supabase/admin";
import { createSessionClient } from "@/server/supabase/session";

const done = () => new NextResponse(null, { status: 204 });

/**
 * Otvaranje s internog računa (prijavljeni admin) se ne broji, da lijevak pokazuje stvarne posjetitelje.
 * Čita se samo postojeća sesija; ništa o posjetitelju se ne sprema. Ako provjera zakaže, otvaranje se broji.
 */
async function isInternalViewer(): Promise<boolean> {
  try {
    const viewer = await getViewer();
    if (!viewer || viewer.isAnonymous) {
      return false;
    }
    const { data } = await (await createSessionClient()).rpc("is_admin");
    return data === true;
  } catch {
    return false;
  }
}

/** Koliko se otvaranja s jedne adrese broji na sat: jedne stranice, odnosno cijele skupine (Vodič, imenik, spomeni). */
const PAGE_VIEWS_PER_HOUR = 20;
const SECTION_VIEWS_PER_HOUR = 60;

/** Adresa članka uz otvaranje Vodiča. Stranice „Zdravlje pasa” i „Zdravlje mačaka” nisu članci. */
function articleSlug(page: string, value: unknown): string | null {
  return page === "/vodic" && typeof value === "string" && isValidSlug(value) && !(HUBS as readonly string[]).includes(value)
    ? value
    : null;
}

/**
 * Brojač otvaranja stranice za lijevak i statistiku: samo zbroj po danu i stranici (u Vodiču i po
 * članku), bez kolačića i bez ikakvog identifikatora posjetitelja. Ograničenje po IP sažetku sprječava
 * napuhavanje brojke, a roboti koji se predstave se ne broje.
 */
export async function POST(request: Request) {
  if (isKnownBot(request.headers.get("user-agent"))) {
    return done();
  }
  let page: unknown;
  let article: string | null;
  try {
    const body = (await request.json()) as { page?: unknown; clanak?: unknown };
    page = body.page;
    article = articleSlug(String(page), body.clanak);
  } catch {
    return done();
  }
  if (!isCountedPage(page)) {
    return done();
  }
  const max = (COUNTED_SECTIONS as readonly string[]).includes(page) ? SECTION_VIEWS_PER_HOUR : PAGE_VIEWS_PER_HOUR;
  if (!(await withinRateLimit(`brojac:${page}:${dailyIpHash(request)}`, 3600, max))) {
    return done();
  }
  if (await isInternalViewer()) {
    return done();
  }
  const admin = createAdminClient();
  const { error } = article
    ? await admin.rpc("count_article_view", { p_slug: article })
    : await admin.rpc("count_page_view", { p_page: page });
  if (error) {
    console.error("[brojac] otvaranje nije zabilježeno:", page, error.message);
  }
  return done();
}
