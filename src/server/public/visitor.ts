import "server-only";
import { headers } from "next/headers";
import { createHmac } from "node:crypto";
import { isIPv6 } from "node:net";
import { zagrebDay } from "@/lib/time";
import { env } from "@/server/env";
import { createAdminClient } from "@/server/supabase/admin";
import { createSessionClient } from "@/server/supabase/session";

/**
 * Adresa posjetitelja iza posrednika domaćina. Koristi se samo za sažetak, nikad se ne sprema.
 *
 * Ako je postavljen `CLIENT_IP_HEADER`, vjeruje se samo tom zaglavlju (posrednik ga prepisuje, pa ga
 * posjetitelj ne može podmetnuti). Inače se uzima prva adresa iz `x-forwarded-for`, što je točno
 * samo ako posrednik briše ono što je poslao posjetitelj.
 */
export function clientIp(request: Request): string {
  const trusted = env.clientIpHeader;
  if (trusted) {
    const value = request.headers.get(trusted)?.split(",")[0]?.trim();
    if (value) {
      return value;
    }
  }
  const forwarded = request.headers.get("x-forwarded-for");
  return forwarded?.split(",")[0]?.trim() || request.headers.get("x-real-ip") || "nepoznato";
}

function hmac(value: string): string {
  return createHmac("sha256", env.hashSecret).update(value).digest("hex").slice(0, 40);
}

/**
 * Mreža iz koje posjetitelj dolazi. Jedan priključak uz IPv6 dobije cijelu mrežu /64, pa bi s punom adresom jedan
 * čovjek bio koliko god hoće „različitih” posjetitelja. IPv4 zapisan kao IPv6 (::ffff:a.b.c.d) je i dalje taj IPv4.
 */
function visitorNetwork(ip: string): string {
  if (!isIPv6(ip)) {
    return ip;
  }
  // `URL` adresu svede na jedan zapis: mala slova, bez vodećih nula, a „::” umjesto niza nula.
  const [head, tail] = new URL(`http://[${ip.split("%")[0]}]/`).hostname.slice(1, -1).split("::");
  const parts = (side: string | undefined) => (side ? side.split(":") : []);
  const missing = 8 - parts(head).length - parts(tail).length;
  const groups = [...parts(head), ...Array<string>(missing).fill("0"), ...parts(tail)];
  if (groups.slice(0, 6).join(":") === "0:0:0:0:0:ffff") {
    return groups.slice(6).flatMap((group) => [parseInt(group, 16) >> 8, parseInt(group, 16) & 255]).join(".");
  }
  return `${groups.slice(0, 4).join(":")}::/64`;
}

/** Sažetak IP adrese (uz IPv6 njezine mreže) koji vrijedi samo za današnji dan, pa se posjetitelja ne može pratiti. */
export function dailyIpHash(request: Request, now: Date = new Date()): string {
  return hmac(`ip|${zagrebDay(now)}|${visitorNetwork(clientIp(request))}`);
}

/** Sažetak posjetitelja za dnevnu svijeću: isti uređaj i mreža istog dana daju isti sažetak. */
export function dailyVisitorHash(request: Request, now: Date = new Date()): string {
  return hmac(`posjetitelj|${zagrebDay(now)}|${visitorNetwork(clientIp(request))}|${request.headers.get("user-agent") ?? ""}`);
}

/** Sažetak e-mail adrese za ključ ograničenja, da se adrese ne spremaju u tablicu brojača. */
export function emailRateKey(email: string): string {
  return hmac(`email|${email.trim().toLowerCase()}`);
}

/** Isti IP sažetak u poslužiteljskoj akciji, gdje nema objekta Request, nego samo zaglavlja. */
export async function actionIpHash(): Promise<string> {
  return dailyIpHash(new Request("https://tragsape.local/", { headers: await headers() }));
}

/** Oznaka u zapisu poslužitelja po kojoj se traži kvar ograničenja učestalosti. */
export const RATE_LIMIT_FAILURE_TAG = "[ograničenje-učestalosti] NE RADI";

/** Kvar se zapisuje najviše jednom u minuti, da val zahtjeva ne zatrpa zapis poslužitelja. */
const FAILURE_LOG_INTERVAL_MS = 60_000;
let lastFailureLogAt = 0;
let failuresSinceLastLog = 0;

function reportRateLimitFailure(key: string, reason: string): void {
  failuresSinceLastLog += 1;
  const now = Date.now();
  if (now - lastFailureLogAt < FAILURE_LOG_INTERVAL_MS) {
    return;
  }
  // Iz ključa se zapisuje samo naziv ograničenja (dio prije prve dvotočke), bez sažetka posjetitelja.
  console.error(
    `${RATE_LIMIT_FAILURE_TAG}: zahtjevi se propuštaju bez provjere. Ograničenje „${key.split(":")[0]}”, ` +
      `neprovjerenih zahtjeva od zadnjeg zapisa: ${failuresSinceLastLog}. Razlog: ${reason}`,
  );
  lastFailureLogAt = now;
  failuresSinceLastLog = 0;
}

/**
 * True ako je zahtjev unutar ograničenja učestalosti.
 *
 * Kad sama provjera zakaže (baza nedostupna, greška u funkciji), zahtjev se NAMJERNO pušta. Ovo
 * ograničenje stoji ispred svijeća, poruka, tragova, prijave kodom i učitavanja fotografija: da se
 * pri kvaru zatvara, kvar brojača bi ugasio cijelu uslugu, a ti zahtjevi ionako dalje ovise o istoj
 * bazi, pa bez nje većinom ne prolaze. Zato kvar ne smije ostati tih: zapisuje se s oznakom
 * `RATE_LIMIT_FAILURE_TAG`, najviše jednom u minuti, s brojem zahtjeva koji su prošli neprovjereni.
 */
export async function withinRateLimit(key: string, windowSeconds: number, max: number): Promise<boolean> {
  try {
    const { data, error } = await createAdminClient().rpc("check_rate_limit", {
      p_key: key,
      p_window_seconds: windowSeconds,
      p_max: max,
    });
    if (error) {
      reportRateLimitFailure(key, error.message);
      return true;
    }
    return data === true;
  } catch (error) {
    reportRateLimitFailure(key, error instanceof Error ? error.message : String(error));
    return true;
  }
}

/**
 * Vraća pokušaj koji je `withinRateLimit` upravo potrošio, kad zahtjev nije izvršen iz razloga na
 * koji posjetitelj ne utječe (npr. vanjska usluga odgovori „pričekaj"). Smije se zvati samo za
 * pokušaj potrošen u istom zahtjevu. Ako vraćanje zakaže, pokušaj ostaje potrošen: ograničenje je
 * tada strože, nikad blaže.
 */
export async function releaseRateLimit(key: string, windowSeconds: number): Promise<void> {
  try {
    await createAdminClient().rpc("release_rate_limit", { p_key: key, p_window_seconds: windowSeconds });
  } catch {
    // Namjerno tiho: vidi opis iznad.
  }
}

/** Provjera Turnstile tokena. Bez ključa je isključena i oslanjamo se na zamku i ograničenja. */
export async function passesTurnstile(token: string | null | undefined, request: Request): Promise<boolean> {
  const secret = env.turnstileSecretKey;
  if (!secret) {
    return true;
  }
  if (!token) {
    return false;
  }
  try {
    const response = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST",
      body: new URLSearchParams({ secret, response: token, remoteip: clientIp(request) }),
    });
    const result = (await response.json()) as { success?: boolean };
    return result.success === true;
  } catch {
    return false;
  }
}

export type PublicTarget = {
  id: string;
  ownerId: string;
  slug: string;
  name: string;
  guestbookMode: string;
};

/**
 * Objavljeni memorijal koji ovaj posjetitelj smije vidjeti (javan, „samo s linkom" uz ključ,
 * ili privatan za članove). Vraća null ako ga RLS ne pokaže.
 */
export async function findPublicTarget(memorialId: string, shareKey: string | null | undefined): Promise<PublicTarget | null> {
  const supabase = await createSessionClient({ shareKey: shareKey ?? null });
  const { data } = await supabase
    .from("memorials")
    .select("id, owner_id, slug, name, status, guestbook_mode")
    .eq("id", memorialId)
    .eq("status", "published")
    .maybeSingle();
  if (!data) {
    return null;
  }
  return {
    id: data.id,
    ownerId: data.owner_id,
    slug: data.slug,
    name: data.name,
    guestbookMode: data.guestbook_mode,
  };
}
