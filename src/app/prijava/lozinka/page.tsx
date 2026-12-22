import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { PasswordForm } from "@/components/auth/password-form";
import { PageShell } from "@/components/site-chrome";
import { Card } from "@/components/ui/card";
import { withNextPath } from "@/lib/site-path";
import { auth } from "@/messages/hr/auth";
import { safeNextPath } from "@/server/auth";

export const metadata: Metadata = { title: auth.password.title, robots: { index: false, follow: false } };

async function SignIn({ searchParams }: Pick<PageProps<"/prijava/lozinka">, "searchParams">) {
  const { dalje } = await searchParams;
  // Bez izričite adrese o odredištu odlučuje akcija: admin u admin, ostali na svoje ljubimce.
  const next = typeof dalje === "string" ? safeNextPath(dalje) : "";
  return (
    <Card className="flex flex-col gap-4">
      <PasswordForm next={next} />
      <div className="flex flex-wrap gap-x-6">
        <Link href={withNextPath("/prijava/nova-lozinka", next)} className="inline-flex min-h-11 items-center text-[15px] font-bold text-teal underline underline-offset-4">
          {auth.password.forgot}
        </Link>
        <Link href={withNextPath("/prijava", next)} className="inline-flex min-h-11 items-center text-[15px] font-bold text-teal underline underline-offset-4">
          {auth.password.codeInstead}
        </Link>
      </div>
    </Card>
  );
}

/** Prijava lozinkom za svakoga tko je u računu postavio lozinku; admin nakon prijave ide u admin. */
export default function PasswordSignInPage(props: PageProps<"/prijava/lozinka">) {
  return (
    <PageShell>
      <div className="flex flex-col gap-5">
        <div className="flex flex-col gap-2">
          <h1 className="text-4xl font-extrabold">{auth.password.title}</h1>
          <p className="text-plum-soft">{auth.password.intro}</p>
        </div>
        <Suspense fallback={<Card className="min-h-48" />}>
          <SignIn searchParams={props.searchParams} />
        </Suspense>
      </div>
    </PageShell>
  );
}
