import { NextResponse } from "next/server";
import { checkGalleryComment, MIN_COMMENT_MS, parseGalleryNo, type CommentProblem } from "@/lib/pet-gallery";
import { addGalleryComment } from "@/server/pet-gallery";
import { readJsonBody } from "@/server/public/json-body";
import { dailyIpHash, withinRateLimit } from "@/server/public/visitor";

const COMMENTS_PER_IP_PER_HOUR = 10;

/** Komentar bez računa; vidi se odmah. Zamka i vrijeme javljaju grešku, da čovjek koji je bio prebrz može ponoviti. */
export async function POST(request: Request) {
  const refuse = (error: CommentProblem | "rate" | "missing" | "failed", status = 400) => NextResponse.json({ error }, { status });
  const body = await readJsonBody(request);
  const no = parseGalleryNo(body.no);
  if (no === null || (body.website ?? "") !== "" || !(Number(body.elapsedMs) >= MIN_COMMENT_MS)) {
    return refuse("failed");
  }
  const checked = checkGalleryComment(body.author, body.text);
  if (!checked.ok) {
    return refuse(checked.reason);
  }
  if (!(await withinRateLimit(`galerija-komentar:${dailyIpHash(request)}`, 3600, COMMENTS_PER_IP_PER_HOUR))) {
    return refuse("rate", 429);
  }
  try {
    const comment = await addGalleryComment(no, checked.author, checked.text);
    return comment ? NextResponse.json({ comment }) : refuse("missing", 404);
  } catch (error) {
    console.error(error);
    return refuse("failed", 500);
  }
}
