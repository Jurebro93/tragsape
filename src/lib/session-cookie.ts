/**
 * Postavke kolačića sesije. Preglednik nikad ne čita sesiju (nema Supabase klijenta u pregledniku),
 * pa je kolačić HttpOnly i, u produkciji, samo preko HTTPS-a.
 */
export const SESSION_COOKIE_OPTIONS = {
  path: "/",
  sameSite: "lax",
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  maxAge: 400 * 24 * 60 * 60,
} as const;
