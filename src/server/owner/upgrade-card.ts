import "server-only";
import { hasSavedBeyondFree, savedBeyondFree, type Memorial, type SavedBeyondFree } from "@/lib/memorial";
import { plural } from "@/lib/text";
import { memorial as messages } from "@/messages/hr/memorial";
import { getViewer } from "@/server/auth";
import { getProducts } from "@/server/catalog";
import { createSessionClient } from "@/server/supabase/session";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/server/supabase/database.types";

/**
 * Kartica za vlasnika na njegovom besplatnom spomenu: što je spremljeno, a posjetitelj ne vidi.
 * Tko je dobiva, odlučuje baza (`owner_upgrade_card`): samo vlasnik objavljenog besplatnog
 * spomena koji je nije sakrio. Suradnik, admin i posjetitelj dobivaju null.
 */

export type OwnerUpgradeCard = {
  saved: SavedBeyondFree;
  /** Cijena Memorijala i bazna cijena, u centima, iz baze. */
  unitAmountCents: number;
  baseAmountCents: number;
};

/** Brojevi skrivenog sadržaja, ili null ako pozivatelj kartice ne smije dobiti. */
export async function loadOwnerCardCounts(
  client: SupabaseClient<Database>,
  memorialId: string,
): Promise<{ timeline: number; letters: number } | null> {
  const { data, error } = await client.rpc("owner_upgrade_card", { p_memorial_id: memorialId });
  const row = error ? null : data?.[0];
  return row ? { timeline: row.timeline_count, letters: row.letter_count } : null;
}

export async function getOwnerUpgradeCard(memorial: Memorial, photoCount: number): Promise<OwnerUpgradeCard | null> {
  const viewer = await getViewer();
  // Prva provjera štedi upit; odlučuje ona u bazi.
  if (!viewer || viewer.id !== memorial.ownerId || memorial.tier !== "free" || memorial.status !== "published") {
    return null;
  }
  const counts = await loadOwnerCardCounts(await createSessionClient(), memorial.id);
  if (!counts) {
    return null;
  }
  const saved = savedBeyondFree(memorial, { photos: photoCount, ...counts });
  if (!hasSavedBeyondFree(saved)) {
    return null;
  }
  const product = (await getProducts()).memorial;
  if (!product) {
    // Memorijal je isključen u adminu: nema ponude, pa ni kartice.
    return null;
  }
  return { saved, unitAmountCents: product.unitAmountCents, baseAmountCents: product.baseAmountCents };
}

/** „priča, 3 osobine i 2 događaja na vremenskoj crti": nabraja činjenice, bez sadržaja. */
export function savedItemsText(saved: SavedBeyondFree): string {
  const t = messages.ownerCard.items;
  const items = [
    saved.story ? t.story : null,
    saved.traits > 0 ? plural(saved.traits, t.traits) : null,
    saved.details > 0 ? plural(saved.details, t.details) : null,
    saved.video ? t.video : null,
    saved.photos > 0 ? plural(saved.photos, t.photos) : null,
    saved.timeline > 0 ? plural(saved.timeline, t.timeline) : null,
    saved.letters > 0 ? plural(saved.letters, t.letters) : null,
  ].filter((item): item is string => item !== null);
  if (items.length <= 1) {
    return items.join("");
  }
  return `${items.slice(0, -1).join(", ")}${messages.ownerCard.and}${items[items.length - 1]}`;
}
