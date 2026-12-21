import { NextResponse } from "next/server";
import { isCountedPage } from "@/lib/counted-pages";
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

/**
 * Brojač otvaranja stranice za lijevak: samo zbroj po danu i stranici, bez kolačića i bez ikakvog
 * identifikatora posjetitelja. Ograničenje po IP sažetku sprječava napuhavanje brojke.
 */
export async function POST(request: Request) {
  let page: unknown;
  try {
    page = ((await request.json()) as { page?: unknown }).page;
  } catch {
    return done();
  }
  if (!isCountedPage(page)) {
    return done();
  }
  if (!(await withinRateLimit(`brojac:${page}:${dailyIpHash(request)}`, 3600, 20))) {
    return done();
  }
  if (await isInternalViewer()) {
    return done();
  }
  const { error } = await createAdminClient().rpc("count_page_view", { p_page: page });
  if (error) {
    console.error("[brojac] otvaranje nije zabilježeno:", page, error.message);
  }
  return done();
}
