const LOCAL_HOSTS = ["127.0.0.1", "localhost", "[::1]"];

/** Je li adresa baze na ovom računalu. Neispravna adresa se ne smatra lokalnom. */
export function isLocalDatabase(url: string): boolean {
  try {
    return LOCAL_HOSTS.includes(new URL(url).hostname);
  } catch {
    return false;
  }
}

/**
 * Adresa baze na koju bi testovi pisali: ona iz okruženja, a bez nje ona iz sadržaja `.env.local`
 * (isti redoslijed kao pomoćni modul za Supabase i `process.loadEnvFile`). Null kad je nigdje nema.
 */
export function databaseUrl(environment: string | undefined, envFile: string): string | null {
  if (environment) {
    return environment;
  }
  const match = /^\s*(?:export\s+)?NEXT_PUBLIC_SUPABASE_URL\s*=\s*(.*?)\s*$/m.exec(envFile);
  const value = match?.[1].replace(/^(["'])(.*)\1$/, "$2") ?? "";
  return value === "" ? null : value;
}
