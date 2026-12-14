import { NextResponse } from "next/server";
import { checkCorrectionMessage, normalizeSubject } from "@/lib/corrections";
import { normalizePage } from "@/lib/requests";
import { createCorrectionReport } from "@/server/corrections";
import { dailyIpHash, withinRateLimit } from "@/server/public/visitor";

const MIN_FILL_MS = 2500;

/**
 * Prijava netočnog podatka. Zamka, vrijeme ispunjavanja i ograničenje po IP sažetku.
 * Odgovor nosi tajnu kojom posjetitelj odmah nakon toga može zatražiti kod za popust.
 */
export async function POST(request: Request) {
  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "failed" }, { status: 400 });
  }
  const elapsedMs = typeof body.elapsedMs === "number" ? body.elapsedMs : 0;
  // Robot dobiva odgovor koji izgleda kao uspjeh, a ništa se ne sprema ni ne izdaje.
  if ((typeof body.website === "string" && body.website !== "") || elapsedMs < MIN_FILL_MS) {
    return NextResponse.json({ status: "sent", token: null });
  }
  const message = checkCorrectionMessage(body.message);
  if (!message.ok) {
    return NextResponse.json({ error: "message" }, { status: 400 });
  }
  const page = normalizePage(body.page);
  if (!page) {
    return NextResponse.json({ error: "failed" }, { status: 400 });
  }
  const ipHash = dailyIpHash(request);
  if (!(await withinRateLimit(`ispravci:${ipHash}`, 3600, 5))) {
    return NextResponse.json({ error: "rate" }, { status: 429 });
  }
  try {
    const { token } = await createCorrectionReport({ page, subject: normalizeSubject(body.subject), message: message.message, ipHash });
    return NextResponse.json({ status: "sent", token });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: "failed" }, { status: 500 });
  }
}
