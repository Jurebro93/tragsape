import { NextResponse } from "next/server";
import { isCorrectionEmail } from "@/lib/corrections";
import { claimCorrectionCoupon } from "@/server/corrections";
import { dailyIpHash, withinRateLimit } from "@/server/public/visitor";

/** Kod za popust kao zahvala za prijavu. Traži tajnu iz odgovora na prijavu; bez nje nema koda. */
export async function POST(request: Request) {
  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "failed" }, { status: 400 });
  }
  const token = typeof body.token === "string" ? body.token : "";
  if (!/^[0-9a-f]{48}$/.test(token)) {
    return NextResponse.json({ error: "expired" }, { status: 400 });
  }
  const email = typeof body.email === "string" ? body.email.trim() : "";
  if (!isCorrectionEmail(email)) {
    return NextResponse.json({ error: "email" }, { status: 400 });
  }
  const ipHash = dailyIpHash(request);
  if (!(await withinRateLimit(`ispravci-kupon:${ipHash}`, 86400, 5))) {
    return NextResponse.json({ error: "rate" }, { status: 429 });
  }
  try {
    const result = await claimCorrectionCoupon({ token, email, newsletter: body.newsletter === true });
    if (result.status === "expired") {
      return NextResponse.json({ error: "expired" }, { status: 400 });
    }
    return NextResponse.json({ status: "sent" });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: "failed" }, { status: 500 });
  }
}
