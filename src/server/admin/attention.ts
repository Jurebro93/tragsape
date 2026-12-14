import "server-only";
import { readAttention, type AttentionNumbers } from "@/lib/admin-dashboard";
import { createSessionClient } from "@/server/supabase/session";
import { must } from "./queries";

/** Što čeka admina. Čita klijent sa sesijom; funkcija u bazi odbija svakoga tko nije admin. */
export async function loadAttention(): Promise<AttentionNumbers> {
  const supabase = await createSessionClient();
  return readAttention(must(await supabase.rpc("admin_attention"), "obavijesti admina"));
}
