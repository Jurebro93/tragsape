"use server";

import { refresh } from "next/cache";
import { corrections } from "@/messages/hr/corrections";
import { isUuid } from "@/server/admin/forms";
import { requireAdmin } from "@/server/auth";
import { createSessionClient } from "@/server/supabase/session";

/** Prijava je ispravljena, odbijena ili vraćena u nove. Mijenja se kroz RLS, kao admin. */
export async function setCorrectionStatusAction(formData: FormData): Promise<void> {
  await requireAdmin("/admin/ispravci");
  const id = String(formData.get("id") ?? "");
  const raw = String(formData.get("status") ?? "");
  const status = raw === "fixed" || raw === "rejected" ? raw : "new";
  if (!isUuid(id)) return;
  const now = new Date().toISOString();
  const supabase = await createSessionClient();
  const { error } = await supabase
    .from("correction_reports")
    .update({ status, updated_at: now, resolved_at: status === "new" ? null : now })
    .eq("id", id);
  if (error) throw new Error(`${corrections.admin.failed} ${error.message}`);
  refresh();
}
