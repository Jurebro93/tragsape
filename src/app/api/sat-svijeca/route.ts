import { connection, NextResponse } from "next/server";
import { zagrebDayStart } from "@/lib/time";
import { getCandleSummary } from "@/server/meadow";
import { getEveningCandles } from "@/server/memorials/livada";

const HOUR = 60 * 60 * 1000;

/**
 * Svijeće upaljene večeras (od 18:00 po zagrebačkom vremenu) na javnim spomenima, i sažetak sinoćnje
 * večeri (od 18:00 do ponoći): samo dva zbroja, koja Livada prikazuje izvan sata svijeća. Popis spomena
 * ima najviše 60 ljubimaca, pa se i večerašnji zbroj čita zasebno, iz istog sažetka.
 */
export async function GET() {
  await connection();
  const dayStart = zagrebDayStart();
  const since = new Date(dayStart.getTime() + 18 * HOUR);
  // Podne prethodnog dana sigurno pada u jučerašnji dan, i kad se pomiče sat.
  const previousSince = new Date(zagrebDayStart(new Date(dayStart.getTime() - 12 * HOUR)).getTime() + 18 * HOUR);
  // Podne idućeg dana, iz istog razloga; ponoć kao kraj daje jedan zapis u predmemoriji po večeri.
  const dayEnd = zagrebDayStart(new Date(dayStart.getTime() + 36 * HOUR));
  const [memorials, tonight, previous] = await Promise.all([
    getEveningCandles(since.toISOString()),
    getCandleSummary(since.toISOString(), dayEnd.toISOString()),
    getCandleSummary(previousSince.toISOString(), dayStart.toISOString()),
  ]);
  return NextResponse.json(
    { since: since.toISOString(), total: tonight.total, pets: tonight.pets, memorials, previous },
    { headers: { "Cache-Control": "public, max-age=60" } },
  );
}
