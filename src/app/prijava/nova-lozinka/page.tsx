import type { Metadata } from "next";
import Link from "next/link";
import { PasswordResetForm } from "@/components/auth/password-reset-form";
import { PageShell } from "@/components/site-chrome";
import { Card } from "@/components/ui/card";
import { auth } from "@/messages/hr/auth";

export const metadata: Metadata = { title: auth.reset.title, robots: { index: false, follow: false } };

/** Zaboravljena lozinka: kod iz e-maila i nova lozinka. */
export default function PasswordResetPage() {
  return (
    <PageShell>
      <div className="flex flex-col gap-5">
        <div className="flex flex-col gap-2">
          <h1 className="text-4xl font-extrabold">{auth.reset.title}</h1>
          <p className="text-plum-soft">{auth.reset.intro}</p>
        </div>
        <Card className="flex flex-col gap-4">
          <PasswordResetForm />
          <Link href="/prijava" className="inline-flex min-h-11 items-center self-start text-[15px] font-bold text-teal underline underline-offset-4">
            {auth.password.codeInstead}
          </Link>
        </Card>
      </div>
    </PageShell>
  );
}
