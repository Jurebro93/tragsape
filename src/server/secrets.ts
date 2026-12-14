import "server-only";
import { readFile } from "node:fs/promises";
import type { SecretName } from "@/lib/secret-keys";

/**
 * Predaje tajne lokalnom obrascu `postavke.py` na istom poslužitelju. On ih zapiše u
 * /etc/tragsape/env i ponovno pokrene aplikaciju, pa nova vrijednost vrijedi za nekoliko sekundi.
 * Aplikacija sama nema pravo pisati u tu datoteku; zna samo token obrasca (grupa `app`).
 * Vrijednosti se nigdje ne zapisuju ni ne vraćaju.
 */
const TOKEN_FILE = process.env.SECRETS_TOKEN_FILE ?? "/etc/tragsape/postavke-token";
const FORM_URL = process.env.SECRETS_FORM_URL ?? "http://127.0.0.1:8099";

export type SaveSecretsResult = { ok: true } | { ok: false; reason: "no-token" | "unavailable" | "rejected" | "failed" };

export async function saveSecrets(values: Partial<Record<SecretName, string>>): Promise<SaveSecretsResult> {
  let token: string;
  try {
    token = (await readFile(TOKEN_FILE, "utf8")).trim();
  } catch {
    return { ok: false, reason: "no-token" };
  }
  if (!/^[A-Za-z0-9_-]+$/.test(token)) {
    return { ok: false, reason: "no-token" };
  }
  try {
    const response = await fetch(`${FORM_URL}/${token}`, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams(values as Record<string, string>).toString(),
      signal: AbortSignal.timeout(10_000),
      cache: "no-store",
    });
    if (response.status === 400) {
      return { ok: false, reason: "rejected" };
    }
    const text = await response.text();
    return response.ok && text.includes("Spremljeno") ? { ok: true } : { ok: false, reason: "failed" };
  } catch {
    return { ok: false, reason: "unavailable" };
  }
}
