import { NextResponse } from "next/server";
import { isGalleryReaction, parseGalleryNo } from "@/lib/pet-gallery";
import { setGalleryReaction } from "@/server/pet-gallery";
import { readJsonBody } from "@/server/public/json-body";
import { dailyIpHash, dailyVisitorHash, withinRateLimit } from "@/server/public/visitor";

const REACTIONS_PER_IP_PER_HOUR = 120;

/** Reakcija bez računa: jedna po vrsti, posjetitelju i danu. `on: false` miče onu koja je dodana danas. */
export async function POST(request: Request) {
  const { no: rawNo, kind, on } = await readJsonBody(request);
  const no = parseGalleryNo(rawNo);
  if (no === null || !isGalleryReaction(kind) || typeof on !== "boolean") {
    return NextResponse.json({ error: "failed" }, { status: 400 });
  }
  if (!(await withinRateLimit(`galerija-reakcija:${dailyIpHash(request)}`, 3600, REACTIONS_PER_IP_PER_HOUR))) {
    return NextResponse.json({ error: "rate" }, { status: 429 });
  }
  try {
    const reactions = await setGalleryReaction(no, kind, dailyVisitorHash(request), on);
    return reactions ? NextResponse.json({ reactions }) : NextResponse.json({ error: "missing" }, { status: 404 });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: "failed" }, { status: 500 });
  }
}
