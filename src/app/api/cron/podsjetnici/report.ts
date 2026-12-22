import "server-only";
import { zagrebDay } from "@/lib/time";
import { fill } from "@/lib/text";
import { adminPanel } from "@/messages/hr/admin-panel";
import { alertOwner } from "@/server/email/service-notice";
import { createAdminClient } from "@/server/supabase/admin";
import type { Json } from "@/server/supabase/database.types";

const t = adminPanel.system.daily;

export type DailyPart = keyof typeof t.parts;

/**
 * Zapisuje zadnje pokretanje dnevnog posla (`job_runs`, vidi se u adminu na Stanje sustava) i, kad neki dio
 * nije prošao, javlja na info@tragsape.com, najviše jednom dnevno. Nikad ne baca grešku.
 */
export async function reportDailyRun(run: { startedAt: Date; summary: Json; failedParts: DailyPart[] }): Promise<void> {
  const ok = run.failedParts.length === 0;
  const finishedAt = new Date().toISOString();
  try {
    const { error } = await createAdminClient()
      .from("job_runs")
      .upsert({
        job: "dnevni",
        started_at: run.startedAt.toISOString(),
        finished_at: finishedAt,
        ok,
        // Bez ovog polja u upisu ostaje zapisano vrijeme zadnjeg uspjeha.
        ...(ok ? { last_ok_at: finishedAt } : {}),
        summary: run.summary,
        failed_parts: run.failedParts,
      });
    if (error) {
      throw new Error(error.message);
    }
  } catch (error) {
    console.error("[cron] pokretanje nije zapisano", error);
  }
  if (ok) {
    return;
  }
  await alertOwner(
    `dnevni-posao:${zagrebDay(run.startedAt)}`,
    {
      subject: t.email.subject,
      heading: t.email.heading,
      paragraphs: [fill(t.email.failed, { parts: run.failedParts.map((part) => t.parts[part]).join(", ") }), t.email.retry],
      button: { label: t.email.cta, path: "/admin/sustav" },
      footnote: t.email.footnote,
    },
    { maxAttempts: 10, retryMinutes: 0, evenWithoutDatabase: true },
  );
}
