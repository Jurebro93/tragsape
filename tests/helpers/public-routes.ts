import { adminClient, createDraft, type TestUser } from "./supabase";

/**
 * Pomoć za testove javnih ruta (poruke, svijeće, tragovi, slike): objavljen spomen u zadanoj
 * vidljivosti, zahtjev posjetitelja s vlastitom adresom i popunjavanje brojača učestalosti.
 */

export type Visibility = "public" | "unlisted" | "private";

export type TestMemorial = { id: string; slug: string; shareKey: string };

/** Objavljen spomen. Nejavna vidljivost traži Memorijal, pa paket postavlja servisna uloga kao webhook. */
export async function publishedMemorial(owner: TestUser, visibility: Visibility = "public", name = "Medo"): Promise<TestMemorial> {
  const admin = adminClient();
  const id = await createDraft(owner.client, name);
  const published = await owner.client.rpc("publish_memorial", { p_id: id });
  if (published.error) {
    throw new Error(`Spomen nije objavljen: ${published.error.message}`);
  }
  if (visibility !== "public") {
    const paid = await admin.from("memorials").update({ tier: "memorial" }).eq("id", id);
    if (paid.error) {
      throw new Error(`Paket nije postavljen: ${paid.error.message}`);
    }
    const changed = await owner.client.rpc("set_memorial_visibility", { p_id: id, p_visibility: visibility });
    if (changed.error) {
      throw new Error(`Vidljivost nije postavljena: ${changed.error.message}`);
    }
  }
  const { data, error } = await admin.from("memorials").select("slug, share_key, status, visibility").eq("id", id).single();
  if (error || !data || data.status !== "published" || data.visibility !== visibility) {
    throw new Error(`Spomen nije u očekivanom stanju: ${error?.message ?? JSON.stringify(data)}`);
  }
  return { id, slug: data.slug, shareKey: data.share_key };
}

/** Adresa iz dokumentacijskog raspona, nova u svakom pozivu, da testovi ne dijele brojače. */
export function randomIp(): string {
  const part = () => 1 + Math.floor(Math.random() * 253);
  return `198.51.${part()}.${part()}-${crypto.randomUUID().slice(0, 8)}`;
}

/** Troši `count` pokušaja na brojaču, kao da je toliko zahtjeva već stiglo u ovom satu. */
export async function spendRateLimit(key: string, count: number, windowSeconds = 3600): Promise<void> {
  const admin = adminClient();
  for (let spent = 0; spent < count; spent += 1) {
    const { error } = await admin.rpc("check_rate_limit", { p_key: key, p_window_seconds: windowSeconds, p_max: count });
    if (error) {
      throw new Error(`Brojač nije popunjen: ${error.message}`);
    }
  }
}

/** Koliko je pokušaja zapisano pod ključem (svi prozori zajedno). */
export async function rateLimitCount(key: string): Promise<number> {
  const { data, error } = await adminClient().from("rate_limits").select("count").eq("key", key);
  if (error) {
    throw new Error(`Brojač nije pročitan: ${error.message}`);
  }
  return (data ?? []).reduce((sum, row) => sum + row.count, 0);
}
