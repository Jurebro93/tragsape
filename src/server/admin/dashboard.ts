import "server-only";
import { readDashboard, type DashboardNumbers } from "@/lib/admin-dashboard";
import { createSessionClient } from "@/server/supabase/session";
import { loadFunnel, type FunnelPeriod, type FunnelReport } from "./funnel";
import { must } from "./queries";

/** Sve za nadzornu ploču admina. Čita klijent sa sesijom; bez adminove uloge baza ne vraća ništa. */

export type Dashboard = {
  numbers: DashboardNumbers;
  funnel: FunnelReport;
};

export async function loadDashboard(days: FunnelPeriod): Promise<Dashboard> {
  const supabase = await createSessionClient();
  const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();
  const [board, funnel] = await Promise.all([supabase.rpc("admin_dashboard", { p_since: since }), loadFunnel(days)]);
  return { numbers: readDashboard(must(board, "nadzorna ploča")), funnel };
}
