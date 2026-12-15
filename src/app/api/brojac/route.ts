import { NextResponse } from "next/server";
import { dailyIpHash, withinRateLimit } from "@/server/public/visitor";
import { createAdminClient } from "@/server/supabase/admin";

const PAGES = new Set(["/izradi", "/livada"]);

/**
 * Brojač otvaranja stranice za lijevak: samo zbroj po danu i stranici, bez kolačića i bez ikakvog
 * identifikatora posjetitelja. Ograničenje po IP sažetku sprječava napuhavanje brojke.
 */
export async function POST(request: Request) {
  let page = "";
  try {
    const body = (await request.json()) as { page?: unknown };
    page = typeof body.page === "string" ? body.page : "";
  } catch {
    return new NextResponse(null, { status: 204 });
  }
  if (!PAGES.has(page)) {
    return new NextResponse(null, { status: 204 });
  }
  if (!(await withinRateLimit(`brojac:${page}:${dailyIpHash(request)}`, 3600, 20))) {
    return new NextResponse(null, { status: 204 });
  }
  await createAdminClient().rpc("count_page_view", { p_page: page });
  return new NextResponse(null, { status: 204 });
}
