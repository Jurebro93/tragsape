import { NextResponse } from "next/server";
import { findFlowerByViewKey } from "@/server/meadow";
import { dailyIpHash, withinRateLimit } from "@/server/public/visitor";

/**
 * „Moj cvijet” iz e-maila: ključ prepoznavanja zamjenjuje se za broj cvijeta, koji preglednik zatim pamti.
 * Vraća samo broj (javan podatak); ključ ne daje nikakva prava nad tragom.
 */
export async function POST(request: Request) {
  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid" }, { status: 400 });
  }
  const key = typeof body.key === "string" ? body.key : "";
  if (!(await withinRateLimit(`livada-moj:${dailyIpHash(request)}`, 3600, 30))) {
    return NextResponse.json({ error: "rate" }, { status: 429 });
  }
  try {
    const number = await findFlowerByViewKey(key);
    if (number === null) {
      return NextResponse.json({ error: "invalid" }, { status: 404 });
    }
    return NextResponse.json({ number }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: "failed" }, { status: 500 });
  }
}
