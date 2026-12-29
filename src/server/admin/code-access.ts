import "server-only";
import { readFile } from "node:fs/promises";

/**
 * Kako poslužitelj preuzima kod s GitHuba. Zapisuje `deploy/hetzner/deploy.sh`: javni dio ključa i stanje
 * zadnje provjere. Tajni dio ključa se ovdje nikad ne čita.
 */
const PUBLIC_KEY_FILE = process.env.DEPLOY_PUBLIC_KEY_FILE ?? "/etc/tragsape/deploy-key.pub";
const STATE_FILE = process.env.DEPLOY_ACCESS_FILE ?? "/etc/tragsape/kod-pristup";

/** `kljuc`: preuzima ključem, repozitorij smije biti privatan; `javno`: bez ključa; `nema`: ne može preuzeti. */
export type CodeAccessState = "kljuc" | "javno" | "nema" | "nepoznato";
export type CodeAccess = { state: CodeAccessState; publicKey: string | null };

const STATES: readonly CodeAccessState[] = ["kljuc", "javno", "nema"];

async function read(path: string): Promise<string> {
  try {
    return (await readFile(path, "utf8")).trim();
  } catch {
    return "";
  }
}

export async function loadCodeAccess(): Promise<CodeAccess> {
  const [state, key] = await Promise.all([read(STATE_FILE), read(PUBLIC_KEY_FILE)]);
  return {
    state: STATES.find((known) => known === state) ?? "nepoznato",
    // Prikazuje se samo ono što doista jest javni ključ.
    publicKey: /^ssh-ed25519 [A-Za-z0-9+/]+=*( [\w.@-]+)?$/.test(key) ? key : null,
  };
}
