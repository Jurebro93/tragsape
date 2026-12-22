import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { SESSION_COOKIE_OPTIONS } from "@/lib/session-cookie";

/**
 * Stranice s tajnom u adresi imaju `Referrer-Policy: no-referrer` (next.config.ts). Obrazac pritisnut prije nego što se
 * učitaju skripte preglednik s njih šalje uz `Origin: null`, a Next takvu poslužiteljsku akciju odbija. `Sec-Fetch-Site`
 * upisuje sam preglednik i tuđa ga stranica ne može podmetnuti, pa `same-origin` znači da je obrazac naš.
 */
function restoreOwnOrigin(request: NextRequest): boolean {
  const { headers } = request;
  if (request.method !== "POST" || headers.get("origin") !== "null" || headers.get("sec-fetch-site") !== "same-origin") {
    return false;
  }
  headers.set("origin", `${request.nextUrl.protocol}//${headers.get("x-forwarded-host") ?? headers.get("host")}`);
  return true;
}

/**
 * Osvježava sesiju Supabasea prije poslužiteljskih komponenti (one ne mogu postaviti kolačić).
 * Posjetitelji bez sesije prolaze bez ijednog poziva.
 */
export async function proxy(request: NextRequest) {
  const hasSession = request.cookies.getAll().some((cookie) => cookie.name.startsWith("sb-"));
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  const ownOrigin = restoreOwnOrigin(request);
  if (!hasSession || !url || !key) {
    return ownOrigin ? NextResponse.next({ request }) : NextResponse.next();
  }

  let response = NextResponse.next({ request });
  const supabase = createServerClient(url, key, {
    cookieOptions: SESSION_COOKIE_OPTIONS,
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        for (const { name, value } of cookiesToSet) {
          request.cookies.set(name, value);
        }
        response = NextResponse.next({ request });
        for (const { name, value, options } of cookiesToSet) {
          response.cookies.set(name, value, options);
        }
      },
    },
  });
  await supabase.auth.getClaims();
  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|slike/|api/stripe/|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|woff2?)$).*)",
  ],
};
