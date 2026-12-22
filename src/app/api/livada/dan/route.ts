import { NextResponse } from "next/server";
import { isRememberDay } from "@/lib/meadow";
import { saveRememberDay } from "@/server/meadow";
import { dailyIpHash, withinRateLimit } from "@/server/public/visitor";

/**
 * „Dan kojeg se sjećaš”: neobavezan dan i mjesec koji posjetitelj upiše nakon slanja traga. Godišnji
 * podsjetnik tada stiže taj dan. Upis traži ključ iz odgovora na slanje traga, koji vrijedi samo za to
 * i samo prvi dan; pravo se ne izvodi ni iz čega drugog u zahtjevu.
 */
export async function POST(request: Request) {
  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid" }, { status: 400 });
  }
  const number = typeof body.number === "number" ? body.number : 0;
  const key = typeof body.key === "string" ? body.key : "";
  if (!isRememberDay(body.month, body.day)) {
    return NextResponse.json({ error: "invalid" }, { status: 400 });
  }
  if (!(await withinRateLimit(`livada-dan:${dailyIpHash(request)}`, 3600, 20))) {
    return NextResponse.json({ error: "rate" }, { status: 429 });
  }
  try {
    const saved = await saveRememberDay({ number, key, month: body.month as number, day: body.day as number });
    if (!saved) {
      return NextResponse.json({ error: "invalid" }, { status: 404 });
    }
    return NextResponse.json({ status: "saved" }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: "failed" }, { status: 500 });
  }
}
