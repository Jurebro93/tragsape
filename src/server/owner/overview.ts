import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/server/supabase/database.types";

/** Što na popisu „Moji ljubimci” čeka vlasnika: neodobrene poruke i paket koji još nije iskorišten. */

type Client = SupabaseClient<Database>;

/**
 * Broj poruka koje čekaju odobrenje, po spomenu. Neodobrene poruke RLS pokazuje samo vlasniku i
 * suradniku koji spomen smije uređivati, pa drugi dobivaju prazno.
 */
export async function pendingMessageCounts(client: Client, memorialIds: string[]): Promise<Map<string, number>> {
  const counts = new Map<string, number>();
  if (memorialIds.length === 0) {
    return counts;
  }
  const { data } = await client.from("guestbook_entries").select("memorial_id").in("memorial_id", memorialIds).eq("status", "pending");
  for (const { memorial_id } of data ?? []) {
    counts.set(memorial_id, (counts.get(memorial_id) ?? 0) + 1);
  }
  return counts;
}

export type WaitingPackage = { id: string; tier: "memorial" | "portrait" };

/** Plaćeni ili poklonjeni paketi na računu koji nisu vezani ni uz jedan spomen, redom kojim se troše. */
export async function waitingPackages(client: Client, ownerId: string): Promise<WaitingPackage[]> {
  const { data } = await client
    .from("entitlements")
    .select("id, tier")
    // Admin kroz RLS vidi sve pakete; ovdje su samo vlastiti.
    .eq("owner_id", ownerId)
    .eq("status", "available")
    .order("created_at", { ascending: true });
  return (data ?? []).map((row) => ({ id: row.id, tier: row.tier === "portrait" ? "portrait" : "memorial" }));
}
