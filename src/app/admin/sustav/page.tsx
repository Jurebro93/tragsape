import { headers } from "next/headers";
import { Suspense } from "react";
import { resolveStripeIssueAction } from "@/app/admin/sustav/actions";
import { CopyKey } from "@/app/admin/sustav/copy-key";
import { SecretsForm } from "@/app/admin/sustav/secrets-form";
import { TestEmailForm } from "@/app/admin/sustav/test-email-form";
import { ActionButton } from "@/components/admin/action-form";
import { EmptyState, RowLink, Section } from "@/components/admin/ui";
import { buttonClass } from "@/components/ui/button";
import { Card, Chip } from "@/components/ui/card";
import { formatMoment, issueReasons } from "@/lib/order-notice";
import { fill } from "@/lib/text";
import { adminPanel } from "@/messages/hr/admin-panel";
import { loadCodeAccess, type CodeAccess } from "@/server/admin/code-access";
import {
  RESOLUTION_NOTE_MAX,
  STRIPE_ISSUE_LIMIT,
  describeDailyRun,
  loadDailyRun,
  loadStripeIssues,
  type StripeIssue,
} from "@/server/admin/system";
import { requireAdmin } from "@/server/auth";
import { stripeKeyMode } from "@/lib/secret-keys";
import { formatBytes, STORAGE_PLAN_BYTES, STORAGE_WARN_BYTES, usedPercent } from "@/lib/storage-usage";
import { env } from "@/server/env";
import { clientIp } from "@/server/public/visitor";
import { createSessionClient } from "@/server/supabase/session";

/**
 * Stanje sustava: što je podešeno, a što još nije. Prikazuje samo postoji li vrijednost,
 * nikad samu tajnu. Tekstovi su ovdje jer je stranica interni alat za puštanje u rad.
 */

type Check = { name: string; ok: boolean; detail: string };

function has(name: string): boolean {
  const value = process.env[name];
  return typeof value === "string" && value.trim() !== "";
}

const t = adminPanel.system;

/** Razlog riječima kad je poznat; inače ono što je zapisano uz događaj. */
function issueText(issue: StripeIssue): string {
  return issueReasons(issue.error).join(" ") || issue.error;
}

/** Plaćanja koja traže pažnju: adminov popis s gumbom „Riješeno". */
function StripeIssues({ open, resolved }: { open: StripeIssue[]; resolved: StripeIssue[] }) {
  return (
    <Section title={t.stripe.title} id="stripe" description={t.stripe.explanation}>
      {open.length === 0 ? (
        <EmptyState>{t.stripe.empty}</EmptyState>
      ) : (
        <ul className="flex flex-col">
          {open.map((issue) => (
            <li key={issue.eventId} className="flex flex-col gap-2 border-b border-line py-3.5 [overflow-wrap:anywhere] last:border-b-0">
              <span className="text-[15px] text-plum-soft">{formatMoment(issue.receivedAt)}</span>
              <span>{issueText(issue)}</span>
              <span className="font-mono text-sm text-plum-soft">
                {issue.type} · {issue.eventId} · {issue.error}
              </span>
              {issue.orderId ? <RowLink href={`/admin/narudzbe/${issue.orderId}`}>{t.stripe.openOrder}</RowLink> : null}
              <ActionButton action={resolveStripeIssueAction.bind(null, issue.eventId)} label={t.stripe.resolve}>
                <input
                  name="note"
                  maxLength={RESOLUTION_NOTE_MAX}
                  aria-label={t.stripe.noteLabel}
                  placeholder={t.stripe.noteLabel}
                  autoComplete="off"
                  className="min-h-11 w-64 max-w-full rounded-2xl border-2 border-line bg-white px-3 text-[16px] text-plum placeholder:text-plum-soft focus:border-teal focus:outline-none"
                />
              </ActionButton>
            </li>
          ))}
        </ul>
      )}
      {open.length === STRIPE_ISSUE_LIMIT ? (
        <p className="text-sm text-plum-soft">{fill(t.stripe.limit, { count: STRIPE_ISSUE_LIMIT })}</p>
      ) : null}
      {resolved.length > 0 ? (
        <div className="flex flex-col gap-1.5">
          <h3 className="text-lg font-extrabold">{t.stripe.resolvedTitle}</h3>
          <ul className="flex flex-col gap-2 text-[15px] [overflow-wrap:anywhere]">
            {resolved.map((issue) => (
              <li key={issue.eventId}>
                {fill(t.stripe.resolvedItem, {
                  time: formatMoment(issue.resolvedAt ?? issue.receivedAt),
                  note: issue.note ?? t.stripe.noNote,
                })}
                <span className="block text-plum-soft">{issueText(issue)}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </Section>
  );
}

/** Koraci za ključ kojim poslužitelj preuzima kod; nestaju čim ključ radi. */
function CodeAccessSteps({ access }: { access: CodeAccess }) {
  if (access.state === "kljuc" || !access.publicKey) {
    return null;
  }
  return (
    <Card id="kod" className="flex flex-col gap-3">
      <h2 className="text-2xl font-extrabold">{t.code.title}</h2>
      <ol className="flex list-decimal flex-col gap-1.5 pl-5">
        {t.code.steps.map((step) => (
          <li key={step}>{step}</li>
        ))}
      </ol>
      <CopyKey value={access.publicKey} />
      <a href={t.code.githubUrl} target="_blank" rel="noreferrer" className={buttonClass("primary", "md", "self-start")}>
        {t.code.openGithub}
      </a>
      <p className="text-sm text-plum-soft">{t.code.safe}</p>
    </Card>
  );
}

async function Status() {
  await requireAdmin("/admin/sustav");
  const supabase = await createSessionClient();
  const [{ data: products, error: productsError }, { data: settings }, issues, dailyRun, storage, codeAccess] = await Promise.all([
    supabase.from("products").select("key, active, offered_on").order("key"),
    supabase.from("settings").select("donation_per_memorial_cents, active_shelter_id").maybeSingle(),
    loadStripeIssues(supabase),
    loadDailyRun(supabase),
    supabase.rpc("admin_storage_usage"),
    loadCodeAccess(),
  ]);
  const usage = storage.data as { bytes?: number; files?: number } | null;
  const usedBytes = Number(usage?.bytes ?? 0);
  const siteUrl = env.siteUrl;
  const requestHeaders = await headers();
  const ipHeader = env.clientIpHeader;
  const forwardedCount = (requestHeaders.get("x-forwarded-for") ?? "").split(",").filter((part) => part.trim() !== "").length;
  const proxyHeaders = ["cf-connecting-ip", "true-client-ip", "x-real-ip"].filter((name) => requestHeaders.has(name));
  const seenIp = clientIp(new Request(siteUrl, { headers: requestHeaders }));
  const ipHeaderWorks = Boolean(ipHeader && requestHeaders.get(ipHeader));
  const stripeKey = process.env.STRIPE_SECRET_KEY ?? "";

  const checks: Check[] = [
    {
      name: "Adresa stranice",
      ok: siteUrl.startsWith("https://"),
      detail: siteUrl.startsWith("https://")
        ? siteUrl
        : `${siteUrl} — u produkciji mora počinjati s https:// (NEXT_PUBLIC_SITE_URL, ugrađuje se pri buildu).`,
    },
    {
      name: "Baza i cjenik",
      ok: !productsError && (products ?? []).length > 0,
      detail: productsError
        ? `Cjenik se ne može pročitati: ${productsError.message}`
        : `Proizvoda: ${(products ?? []).length}; uključeno: ${(products ?? [])
            .filter((product) => product.active)
            .map((product) => product.key)
            .join(", ")}`,
    },
    {
      name: "Cjenik i bazna cijena",
      ok: has("SELLER_TAX_ID") && (products ?? []).filter((product) => product.active).every((product) => product.offered_on),
      detail: [
        has("SELLER_TAX_ID")
          ? "Broj trgovca je upisan i ulazi u naziv datoteke na /cjenik.csv."
          : "Nema SELLER_TAX_ID (OIB ili matični broj): naziv datoteke cjenika na /cjenik.csv počinje s BEZ_BROJA.",
        (products ?? []).filter((product) => product.active).every((product) => product.offered_on)
          ? "Svi proizvodi u prodaji imaju datum ponude."
          : "Nekim proizvodima u prodaji nije upisan datum ponude: upiši ga na dan lansiranja u Cijene i postavke, da bazna cijena prestane pratiti cijenu.",
      ].join(" "),
    },
    {
      name: "Stripe",
      ok: has("STRIPE_SECRET_KEY") && has("STRIPE_WEBHOOK_SECRET"),
      detail: !has("STRIPE_SECRET_KEY")
        ? "Nema STRIPE_SECRET_KEY: kupnja je isključena."
        : !has("STRIPE_WEBHOOK_SECRET")
          ? "Nema STRIPE_WEBHOOK_SECRET: plaćanja se ne bi mogla potvrditi, pa je kupnja isključena."
          : stripeKeyMode(stripeKey) === "test"
            ? "Testni način (sk_test_ ili rk_test_). Naplate nisu stvarne."
            : "Stvarni ključ: naplate su stvarne.",
    },
    {
      name: "E-mail obavijesti",
      ok: has("RESEND_API_KEY"),
      detail: has("RESEND_API_KEY")
        ? `Šalje se s adrese ${env.emailFrom}.`
        : "Nema RESEND_API_KEY: obavijesti se samo zapisuju u dnevnik poslužitelja.",
    },
    {
      name: t.daily.name,
      ...(has("CRON_SECRET") ? describeDailyRun(dailyRun) : { ok: false, detail: t.daily.noSecret }),
    },
    {
      name: "Zaštita obrazaca (Turnstile)",
      ok: has("TURNSTILE_SECRET_KEY") === has("NEXT_PUBLIC_TURNSTILE_SITE_KEY"),
      detail:
        has("TURNSTILE_SECRET_KEY") && has("NEXT_PUBLIC_TURNSTILE_SITE_KEY")
          ? "Uključena."
          : has("TURNSTILE_SECRET_KEY") || has("NEXT_PUBLIC_TURNSTILE_SITE_KEY")
            ? "Postavljen je samo jedan od dva ključa: poruke u knjizi sjećanja neće prolaziti dok ne postaviš oba."
            : "Nije uključena; rade zamka i ograničenja učestalosti.",
    },
    {
      name: "Adresa posjetitelja",
      ok: ipHeaderWorks,
      detail: [
        `Poslužitelj te sada vidi kao ${seenIp}.`,
        ipHeaderWorks
          ? `Čita se iz zaglavlja ${ipHeader}.`
          : ipHeader
            ? `Zaglavlje ${ipHeader} iz CLIENT_IP_HEADER nije stiglo, pa se uzima prva adresa iz x-forwarded-for.`
            : "CLIENT_IP_HEADER nije postavljen, pa se uzima prva adresa iz x-forwarded-for.",
        `U x-forwarded-for stiže adresa: ${forwardedCount}. Druga zaglavlja posrednika: ${proxyHeaders.length > 0 ? proxyHeaders.join(", ") : "nema"}.`,
        ipHeaderWorks
          ? ""
          : "Ako je gore tvoja prava adresa i među zaglavljima je cf-connecting-ip, upiši ga u CLIENT_IP_HEADER: tada se ograničenja učestalosti ne mogu zaobići podmetnutom adresom.",
      ]
        .filter((part) => part !== "")
        .join(" "),
    },
    {
      name: "AI pomoćnik za priču",
      ok: has("ANTHROPIC_API_KEY"),
      detail: has("ANTHROPIC_API_KEY") ? "Uključen." : "Nema ANTHROPIC_API_KEY: pomoćnik je isključen, ostalo radi.",
    },
    {
      name: "Donacije",
      ok: Boolean(settings?.active_shelter_id),
      detail: settings?.active_shelter_id
        ? "Azil je odabran i prikazuje se javno."
        : "Azil još nije odabran: iznosi se bilježe, a javna stranica kaže da će azil biti objavljen.",
    },
    { name: t.code.name, ok: codeAccess.state === "kljuc", detail: t.code.states[codeAccess.state] },
    {
      name: "Prostor za fotografije",
      ok: !storage.error && usedBytes < STORAGE_WARN_BYTES,
      detail: storage.error
        ? `Zauzeće se ne može pročitati: ${storage.error.message}`
        : [
            `Zauzeto ${formatBytes(usedBytes)} od ${formatBytes(STORAGE_PLAN_BYTES)} (${usedPercent(usedBytes)} %), datoteka: ${Number(usage?.files ?? 0)}.`,
            usedBytes < STORAGE_WARN_BYTES
              ? `Besplatni Supabase ima 1 GB. Kad zauzeće prijeđe ${formatBytes(STORAGE_WARN_BYTES)}, vrijeme je za Supabase Pro (25 USD mjesečno, 100 GB).`
              : "Prešli smo 700 MB: prijeđi na Supabase Pro (25 USD mjesečno, 100 GB) prije nego se popuni besplatnih 1 GB.",
          ].join(" "),
    },
  ];

  return (
    <>
      <Card className="flex flex-col">
        <ul className="flex flex-col">
          {checks.map((check) => (
            <li key={check.name} className="flex flex-col gap-1 border-b border-line py-3.5 last:border-b-0">
              <span className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-bold">{check.name}</span>
                <Chip tone={check.ok ? "mint" : "butter"} className="px-2.5 py-0.5 text-[13px]">
                  {check.ok ? "u redu" : "provjeri"}
                </Chip>
              </span>
              <span className="text-[15px] text-plum-soft [overflow-wrap:anywhere]">{check.detail}</span>
            </li>
          ))}
        </ul>
      </Card>
      <CodeAccessSteps access={codeAccess} />
      <StripeIssues open={issues.open} resolved={issues.resolved} />
      <Card className="flex flex-col gap-3">
        <h2 className="text-2xl font-extrabold">Stripe ključevi</h2>
        <p className="text-plum-soft">
          Upiši samo ono što mijenjaš; prazno polje ostaje kakvo jest. Ključ se sprema na poslužitelj, nikad u bazu ni na
          GitHub, i ovdje se više ne prikazuje.
        </p>
        <SecretsForm />
      </Card>
      <Card className="flex flex-col gap-3">
        <h2 className="text-2xl font-extrabold">Probni e-mail</h2>
        <p className="text-plum-soft">Šalje jednu poruku na tvoju adresu, istim putem kojim idu obavijesti vlasnicima.</p>
        <TestEmailForm />
      </Card>
      <Card className="flex flex-col gap-2">
        <h2 className="text-2xl font-extrabold">Što se odavde ne vidi</h2>
        <ul className="flex list-disc flex-col gap-1.5 pl-5 text-[15px]">
          <li>Je li u Supabaseu uključena potvrda e-maila („Confirm email”) i anonimna prijava.</li>
          <li>Jesu li postavljeni hrvatski predlošci e-maila i vlastiti SMTP za kodove prijave.</li>
          <li>Je li Stripe webhook pretplaćen na svih pet događaja.</li>
        </ul>
        <p className="text-sm text-plum-soft">Koraci su u README-u, odjeljak „Postavljanje za produkciju”.</p>
      </Card>
    </>
  );
}

export default function SystemPage() {
  return (
    <>
      <h1 className="text-4xl font-extrabold">Stanje sustava</h1>
      <Suspense fallback={<Card className="min-h-96" />}>
        <Status />
      </Suspense>
    </>
  );
}
