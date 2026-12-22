import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { databaseUrl, isLocalDatabase } from "./local-database";

/**
 * Pokreće se prije svake datoteke s testovima. Testovi servisnim ključem objavljuju spomene, stvaraju
 * narudžbe i mijenjaju cijene, pa nad bazom koja nije lokalna ne smiju ni početi.
 */
let envFile = "";
try {
  envFile = readFileSync(fileURLToPath(new URL("../../.env.local", import.meta.url)), "utf8");
} catch {
  // Bez datoteke vrijedi samo okruženje.
}

const url = databaseUrl(process.env.NEXT_PUBLIC_SUPABASE_URL, envFile);
if (url !== null && !isLocalDatabase(url)) {
  throw new Error(
    "Testovi se pokreću samo nad lokalnim Supabaseom (127.0.0.1 ili localhost), a NEXT_PUBLIC_SUPABASE_URL " +
      "pokazuje drugamo. Postavi lokalne vrijednosti iz „npx supabase status -o env” pa pokušaj ponovno.",
  );
}
