import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { PasswordResetForm } from "@/components/auth/password-reset-form";
import { PageShell } from "@/components/site-chrome";
import { Card } from "@/components/ui/card";
import { withNextPath } from "@/lib/site-path";
import { auth } from "@/messages/hr/auth";
import { safeNextPath } from "@/server/auth";

export const metadata: Metadata = { title: auth.reset.title, robots: { index: false, follow: false } };

async function Reset({ searchParams }: Pick<PageProps<"/prijava/nova-lozinka">, "searchParams">) {
  const { dalje } = await searchParams;
  const next = typeof dalje === "string" ? safeNextPath(dalje) : "";
  return (
    <Card className="flex flex-col gap-4">
      <PasswordResetForm next={next} />
      <Link href={withNextPath("/prijava", next)} className="inline-flex min-h-11 items-center self-start text-[15px] font-bold text-teal underline underline-offset-4">
        {auth.password.codeInstead}
      </Link>
    </Card>
  );
}

/** Zaboravljena lozinka: kod iz e-maila i nova lozinka. */
export default function PasswordResetPage(props: PageProps<"/prijava/nova-lozinka">) {
  return (
    <PageShell>
      <div className="flex flex-col gap-5">
        <div className="flex flex-col gap-2">
          <h1 className="text-4xl font-extrabold">{auth.reset.title}</h1>
          <p className="text-plum-soft">{auth.reset.intro}</p>
        </div>
        <Suspense fallback={<Card className="min-h-48" />}>
          <Reset searchParams={props.searchParams} />
        </Suspense>
      </div>
    </PageShell>
  );
}
