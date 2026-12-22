import "server-only";
import { createHash, timingSafeEqual } from "node:crypto";
import { env } from "@/server/env";

/** Zajedničko za rute koje zove sam poslužitelj, zaglavljem `Authorization: Bearer <CRON_SECRET>`. */

export function json(body: unknown, status: number): Response {
  return Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

/** Usporedba u stalnom vremenu; sažeci izjednačuju duljinu ulaza. */
function sameSecret(provided: string, expected: string): boolean {
  const a = createHash("sha256").update(provided).digest();
  const b = createHash("sha256").update(expected).digest();
  return timingSafeEqual(a, b);
}

/** Odgovor kojim se poziv odbija (503 dok tajna nije postavljena, 401 za pogrešnu), ili null. */
export function refuse(request: Request): Response | null {
  // Zaglavlje se čita prvo, pa se ni GET nikad ne prerenderira.
  const authorization = request.headers.get("authorization") ?? "";
  const secret = env.cronSecret;
  if (!secret) {
    return json({ error: "not_configured" }, 503);
  }
  return sameSecret(authorization, `Bearer ${secret}`) ? null : json({ error: "unauthorized" }, 401);
}
