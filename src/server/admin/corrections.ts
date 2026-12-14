import "server-only";
import { createSessionClient } from "@/server/supabase/session";
import { must } from "./queries";

/** Prijave netočnih podataka za admin. Čita se kroz RLS (samo admin), bez servisnog ključa. */

export const CORRECTION_STATUSES = ["new", "fixed", "rejected"] as const;
export type CorrectionStatus = (typeof CORRECTION_STATUSES)[number];

export type AdminCorrection = {
  id: string;
  page: string;
  subject: string | null;
  message: string;
  status: CorrectionStatus;
  email: string | null;
  createdAt: string;
  /** Kod poslan kao zahvala; null ako posjetitelj nije ostavio e-mail. */
  coupon: { code: string; used: boolean } | null;
};

export function parseCorrectionStatus(value: string | undefined): CorrectionStatus {
  return (CORRECTION_STATUSES as readonly string[]).includes(value ?? "") ? (value as CorrectionStatus) : "new";
}

export async function loadCorrections(status: CorrectionStatus): Promise<AdminCorrection[]> {
  const supabase = await createSessionClient();
  const rows = must(
    await supabase
      .from("correction_reports")
      .select("id, page, subject, message, status, email, created_at, promo_codes(code, redeemed_count)")
      .eq("status", status)
      .order("created_at", { ascending: status === "new" })
      .limit(300),
    "prijave netočnosti",
  );
  return rows.map((row) => ({
    id: row.id,
    page: row.page,
    subject: row.subject,
    message: row.message,
    status: row.status as CorrectionStatus,
    email: row.email,
    createdAt: row.created_at,
    coupon: row.promo_codes ? { code: row.promo_codes.code, used: row.promo_codes.redeemed_count > 0 } : null,
  }));
}
