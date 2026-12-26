import "server-only";
import { fill } from "@/lib/text";
import { formatMoment } from "@/lib/order-notice";
import { adminPanel } from "@/messages/hr/admin-panel";
import type { Json } from "@/server/supabase/database.types";
import { must, type SessionClient } from "./queries";

/** Stanje sustava: zadnji dnevni posao i Stripe događaji koji čekaju admina. Odlučuje RLS. */

const daily = adminPanel.system.daily;

/** Posao ide jednom dnevno u 7:15; nakon ovoliko sati bez zapisa nešto nije u redu. */
const DAILY_STALE_MS = 26 * 60 * 60 * 1000;

export type DailyRun = {
  finished_at: string;
  ok: boolean;
  last_ok_at: string | null;
  summary: Json;
  failed_parts: string[];
};

export async function loadDailyRun(supabase: SessionClient): Promise<DailyRun | null> {
  const { data, error } = await supabase
    .from("job_runs")
    .select("finished_at, ok, last_ok_at, summary, failed_parts")
    .eq("job", "dnevni")
    .maybeSingle();
  if (error) {
    throw new Error(`Admin (dnevni posao): ${error.message}`);
  }
  return data;
}

function field(value: Json | undefined, key: string): Json | undefined {
  return value !== null && typeof value === "object" && !Array.isArray(value) ? value[key] : undefined;
}

const count = (value: Json | undefined): number => (typeof value === "number" ? value : 0);

/** Zapis zadnjeg pokretanja kao redak na stranici Stanje sustava. */
export function describeDailyRun(run: DailyRun | null, now: number = Date.now()): { ok: boolean; detail: string } {
  if (!run) {
    return { ok: false, detail: daily.never };
  }
  const stale = now - new Date(run.finished_at).getTime() > DAILY_STALE_MS;
  const parts: Record<string, string> = daily.parts;
  const stripe = field(run.summary, "stripe");
  const unfulfilled = count(field(stripe, "paid"));
  const detail = [
    fill(daily.ran, { time: formatMoment(run.finished_at) }),
    stale ? daily.stale : "",
    run.ok ? "" : fill(daily.failed, { parts: run.failed_parts.map((part) => parts[part] ?? part).join(", ") }),
    run.ok ? "" : run.last_ok_at ? fill(daily.lastOk, { time: formatMoment(run.last_ok_at) }) : daily.neverOk,
    fill(daily.sent, {
      reminders: count(field(field(run.summary, "reminders"), "sent")),
      gifts: count(field(field(run.summary, "gifts"), "sent")),
      meadow: count(field(field(run.summary, "meadow"), "anniversaries")),
      offers: count(field(field(run.summary, "offers"), "sent")),
      receipts: count(field(field(run.summary, "receipts"), "sent")),
      photos: count(field(field(run.summary, "petPhotos"), "sent")),
    }),
    stripe ? fill(daily.stripe, { checked: count(field(stripe, "checked")), paid: unfulfilled }) : "",
  ];
  return { ok: run.ok && !stale && unfulfilled === 0, detail: detail.filter((part) => part !== "").join(" ") };
}

export const STRIPE_ISSUE_LIMIT = 50;
const RESOLVED_LIMIT = 5;

export type StripeIssue = {
  eventId: string;
  type: string;
  receivedAt: string;
  error: string;
  orderId: string | null;
  resolvedAt: string | null;
  note: string | null;
};

const ISSUE_COLUMNS = "event_id, type, received_at, error, order_id, resolved_at, resolution_note";

/** Neriješeni događaji s greškom i nekoliko zadnjih riješenih, s napomenom. */
export async function loadStripeIssues(supabase: SessionClient): Promise<{ open: StripeIssue[]; resolved: StripeIssue[] }> {
  const events = () => supabase.from("stripe_events").select(ISSUE_COLUMNS).not("error", "is", null);
  const [open, resolved] = await Promise.all([
    events().is("resolved_at", null).order("received_at", { ascending: false }).limit(STRIPE_ISSUE_LIMIT),
    events().not("resolved_at", "is", null).order("resolved_at", { ascending: false }).limit(RESOLVED_LIMIT),
  ]);
  const read = (rows: NonNullable<typeof open.data>): StripeIssue[] =>
    rows.map((row) => ({
      eventId: row.event_id,
      type: row.type,
      receivedAt: row.received_at,
      error: row.error ?? "",
      orderId: row.order_id,
      resolvedAt: row.resolved_at,
      note: row.resolution_note,
    }));
  return { open: read(must(open, "Stripe događaji")), resolved: read(must(resolved, "riješeni Stripe događaji")) };
}

export const RESOLUTION_NOTE_MAX = 500;

/** Označava događaj riješenim. Tko smije, odlučuje RLS: bez uloge admina ne mijenja se nijedan redak. */
export async function resolveStripeIssue(
  supabase: SessionClient,
  eventId: string,
  adminId: string,
  note: string,
): Promise<"done" | "not_found" | "failed"> {
  const { data, error } = await supabase
    .from("stripe_events")
    .update({ resolved_at: new Date().toISOString(), resolved_by: adminId, resolution_note: note || null })
    .eq("event_id", eventId)
    .not("error", "is", null)
    .is("resolved_at", null)
    .select("event_id");
  if (error) {
    return "failed";
  }
  return data.length > 0 ? "done" : "not_found";
}
