import { NextResponse } from "next/server";
import { getFlowerCard } from "@/server/meadow";

/**
 * Podaci spomena za karticu cvijeta na livadi: naslovna fotografija, godine i broj svijeća.
 * Preglednik ih traži tek kad posjetitelj otvori karticu cvijeta sa spomenom. Baza ih vraća samo za
 * objavljen javni spomen; za sve ostalo odgovor je 404 bez ikakvih podataka.
 */
export async function GET(_request: Request, context: RouteContext<"/api/livada/kartica/[broj]">) {
  const { broj } = await context.params;
  const number = /^\d{1,12}$/.test(broj) ? Number(broj) : 0;
  try {
    const card = number > 0 ? await getFlowerCard(number) : null;
    if (!card) {
      return NextResponse.json({ error: "none" }, { status: 404, headers: { "Cache-Control": "no-store" } });
    }
    return NextResponse.json(card, // Bez dijeljene predmemorije: kad spomen prestane biti javan, kartica ga odmah prestaje pokazivati.
    { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: "failed" }, { status: 500 });
  }
}
