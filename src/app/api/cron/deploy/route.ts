import { z } from "zod";
import { json, refuse } from "@/app/api/cron/authorize";
import { fill } from "@/lib/text";
import { adminPanel } from "@/messages/hr/admin-panel";
import { alertOwner } from "@/server/email/service-notice";

/**
 * `deploy/hetzner/deploy.sh` javlja aplikaciji koja i dalje radi da nova verzija nije objavljena, a ona
 * pošalje e-mail na info@tragsape.com, jednom po commitu. Prima samo oznaku commita i korak koji je pao;
 * zapis izgradnje ostaje na poslužitelju.
 */

const t = adminPanel.system.deploy;
const schema = z.object({
  commit: z.string().regex(/^[0-9a-f]{40}$/),
  step: z.enum(["izgradnja", "tipovi", "lint", "pokretanje"]),
});

export async function POST(request: Request): Promise<Response> {
  const refused = refuse(request);
  if (refused) {
    return refused;
  }
  const body = schema.safeParse(await request.json().catch(() => null));
  if (!body.success) {
    return json({ error: "invalid" }, 400);
  }
  const { commit, step } = body.data;
  const outcome = await alertOwner(
    `deploy:${commit}`,
    {
      subject: t.subject,
      heading: t.heading,
      // Verzija koja se ne javi nakon pokretanja već je bila zamijenila staru; ostale padnu prije zamjene.
      paragraphs: [t.steps[step], step === "pokretanje" ? t.restored : t.stays, fill(t.commit, { commit: commit.slice(0, 7) })],
      footnote: t.footnote,
    },
    { maxAttempts: 3, retryMinutes: 0, evenWithoutDatabase: true },
  );
  return json({ outcome }, outcome === "failed" ? 502 : 200);
}
