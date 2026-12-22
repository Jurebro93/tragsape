"use server";

import { refresh } from "next/cache";
import { adminPanel } from "@/messages/hr/admin-panel";
import { formText, type AdminActionState } from "@/server/admin/forms";
import { RESOLUTION_NOTE_MAX, resolveStripeIssue } from "@/server/admin/system";
import { requireAdmin } from "@/server/auth";
import { renderEmail, sendEmail } from "@/server/email/send";
import { env } from "@/server/env";
import { validateSecrets, type SecretName } from "@/lib/secret-keys";
import { saveSecrets } from "@/server/secrets";
import { createSessionClient } from "@/server/supabase/session";

export type TestEmailState = { message: string | null };

/** Probni e-mail na adminovu adresu: provjera da obavijesti stvarno stižu s prave domene. */
export async function sendTestEmailAction(_previous: TestEmailState): Promise<TestEmailState> {
  const viewer = await requireAdmin("/admin/sustav");
  if (!viewer.email) {
    return { message: "Račun nema e-mail adresu." };
  }
  const mail = renderEmail({
    heading: "Probna poruka",
    paragraphs: [
      "Ovo je probna poruka s Traga šape. Ako je čitaš, obavijesti e-mailom rade.",
      `Poslano s adrese ${env.emailFrom} za stranicu ${env.siteUrl}.`,
    ],
  });
  const accepted = await sendEmail({ to: viewer.email, subject: "Trag šape: probna poruka", ...mail });
  if (!accepted && (env.resendApiKey || env.mailpitUrl)) {
    return {
      message: env.resendApiKey
        ? "Servis za slanje nije prihvatio poruku, pa e-mailovi ne odlaze. Provjeri Resend ključ i je li domena pošiljatelja potvrđena; razlog je u dnevniku poslužitelja."
        : "Lokalni testni sandučić (Mailpit) nije prihvatio poruku.",
    };
  }
  return {
    message: env.resendApiKey
      ? `Poruka je predana servisu za slanje na ${viewer.email}. Ako ne stigne, pogledaj dnevnik poslužitelja.`
      : env.mailpitUrl
        ? "Servis za e-mail nije podešen. Poruka je otišla u lokalni testni sandučić (Mailpit)."
        : "Servis za e-mail nije podešen, pa je poruka samo zapisana u dnevnik poslužitelja.",
  };
}

export type SecretsState = { message: string | null; ok: boolean };

const SECRET_LABELS: Record<SecretName, string> = {
  STRIPE_SECRET_KEY: "Stripe Secret key",
  STRIPE_WEBHOOK_SECRET: "Stripe Webhook secret",
  RESEND_API_KEY: "Resend API key",
};

/**
 * Admin upisuje Stripe (i Resend) ključ. Vrijednosti idu samo lokalnom obrascu na poslužitelju,
 * koji ih zapiše u /etc/tragsape/env i ponovno pokrene aplikaciju. Ništa se ne vraća ni ne zapisuje.
 */
export async function saveSecretsAction(_previous: SecretsState, formData: FormData): Promise<SecretsState> {
  await requireAdmin("/admin/sustav");
  const { values, invalid } = validateSecrets(Object.fromEntries(formData));
  if (invalid.length > 0) {
    return { ok: false, message: `Ne izgleda ispravno: ${invalid.map((name) => SECRET_LABELS[name]).join(", ")}. Ništa nije spremljeno.` };
  }
  const names = Object.keys(values) as SecretName[];
  if (names.length === 0) {
    return { ok: false, message: "Nijedno polje nije ispunjeno, pa se ništa ne mijenja." };
  }
  const result = await saveSecrets(values);
  if (!result.ok) {
    return {
      ok: false,
      message:
        result.reason === "rejected"
          ? "Poslužitelj je odbio vrijednosti. Ništa nije spremljeno."
          : result.reason === "no-token"
            ? "Aplikacija ne može pročitati token obrasca za tajne. Dozvola se postavlja pri deployu; pokušaj za nekoliko minuta."
            : result.reason === "unavailable"
              ? "Lokalni obrazac za tajne se ne javlja. Pokušaj ponovno za minutu."
            : "Spremanje nije uspjelo. Pokušaj ponovno za minutu.",
    };
  }
  return {
    ok: true,
    message: `Spremljeno: ${names.map((name) => SECRET_LABELS[name]).join(", ")}. Aplikacija se ponovno pokreće; osvježi stranicu za desetak sekundi.`,
  };
}

/** Zatvara Stripe događaj s greškom, uz neobaveznu napomenu; zvono ga više ne broji. */
export async function resolveStripeIssueAction(
  eventId: string,
  _previous: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  const viewer = await requireAdmin("/admin/sustav");
  const note = formText(formData, "note");
  if (note.length > RESOLUTION_NOTE_MAX) {
    return { error: adminPanel.system.stripe.noteError };
  }
  const outcome = await resolveStripeIssue(await createSessionClient(), String(eventId), viewer.id, note);
  if (outcome !== "done") {
    return { error: outcome === "not_found" ? adminPanel.common.notFound : adminPanel.common.failed };
  }
  refresh();
  return { error: null, done: true };
}
