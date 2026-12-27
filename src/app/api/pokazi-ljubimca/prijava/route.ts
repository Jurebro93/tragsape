import { NextResponse } from "next/server";
import { parseGalleryNo } from "@/lib/pet-gallery";
import { REPORT_REASONS, reportGalleryContent } from "@/server/pet-gallery";
import { readJsonBody } from "@/server/public/json-body";
import { dailyIpHash, withinRateLimit } from "@/server/public/visitor";

const REPORTS_PER_IP_PER_HOUR = 10;
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

/**
 * Prijava fotografije ili komentara. Posjetitelj je ovdje samo mreža (`dailyIpHash`, uz IPv6 cijela /64), bez oznake
 * preglednika: ona se lako mijenja, pa bi jedan čovjek trima prijavama mogao sakriti bilo čiju fotografiju.
 */
export async function POST(request: Request) {
  const body = await readJsonBody(request);
  const no = parseGalleryNo(body.no);
  const commentId = body.commentId ?? null;
  const reason = REPORT_REASONS.find((key) => key === body.reason);
  if (no === null || !reason || (commentId !== null && !(typeof commentId === "string" && UUID.test(commentId)))) {
    return NextResponse.json({ error: "failed" }, { status: 400 });
  }
  const ipHash = dailyIpHash(request);
  if (!(await withinRateLimit(`galerija-prijava:${ipHash}`, 3600, REPORTS_PER_IP_PER_HOUR))) {
    return NextResponse.json({ error: "rate" }, { status: 429 });
  }
  try {
    const found = await reportGalleryContent(no, commentId, reason, ipHash);
    return found ? NextResponse.json({ status: "sent" }) : NextResponse.json({ error: "missing" }, { status: 404 });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: "failed" }, { status: 500 });
  }
}
