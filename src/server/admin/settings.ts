import "server-only";
import { createSessionClient } from "@/server/supabase/session";
import { must } from "./queries";
import { PRODUCT_KEYS } from "./schemas";

/** Cjenik i popust za drugi memorijal. */

export type AdminProduct = {
  key: string;
  name: string;
  unitAmountCents: number;
  baseAmountCents: number;
  /** Dan kad je usluga stavljena u ponudu (YYYY-MM-DD) ili null dok još nije. */
  offeredOn: string | null;
  active: boolean;
};

export type SettingsData = {
  products: AdminProduct[];
  repeatDiscountPct: number;
};

/** Poznati proizvodi idu redom iz cjenika; nepoznati (dodani izravno u bazi) iza njih po ključu. */
function productOrder(key: string): number {
  const index = (PRODUCT_KEYS as readonly string[]).indexOf(key);
  return index === -1 ? PRODUCT_KEYS.length : index;
}

export async function loadSettings(): Promise<SettingsData> {
  const supabase = await createSessionClient();
  const [products, settings] = await Promise.all([
    supabase
      .from("products")
      .select("key, name, unit_amount_cents, base_amount_cents, offered_on, active")
      .then((result) => must(result, "proizvodi")),
    supabase
      .from("settings")
      .select("repeat_discount_pct")
      .eq("id", true)
      .single()
      .then((result) => must(result, "postavke")),
  ]);

  return {
    products: products
      .map((row) => ({
        key: row.key,
        name: row.name,
        unitAmountCents: row.unit_amount_cents,
        baseAmountCents: row.base_amount_cents,
        offeredOn: row.offered_on,
        active: row.active,
      }))
      .sort((a, b) => productOrder(a.key) - productOrder(b.key) || a.key.localeCompare(b.key)),
    repeatDiscountPct: settings.repeat_discount_pct,
  };
}
