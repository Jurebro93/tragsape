import type { Metadata } from "next";
import Link from "next/link";
import { PasswordForm } from "@/components/auth/password-form";
import { PageShell } from "@/components/site-chrome";
import { Card } from "@/components/ui/card";
import { auth } from "@/messages/hr/auth";

export const metadata: Metadata = { title: auth.password.title, robots: { index: false, follow: false } };

/** Prijava lozinkom za svakoga tko je u računu postavio lozinku; admin nakon prijave ide u admin. */
export default function PasswordSignInPage() {
  return (
    <PageShell>
      <div className="flex flex-col gap-5">
        <div className="flex flex-col gap-2">
          <h1 className="text-4xl font-extrabold">{auth.password.title}</h1>
          <p className="text-plum-soft">{auth.password.intro}</p>
        </div>
        <Card className="flex flex-col gap-4">
          <PasswordForm next="" />
          <div className="flex flex-wrap gap-x-6">
            <Link href="/prijava/nova-lozinka" className="inline-flex min-h-11 items-center text-[15px] font-bold text-teal underline underline-offset-4">
              {auth.password.forgot}
            </Link>
            <Link href="/prijava" className="inline-flex min-h-11 items-center text-[15px] font-bold text-teal underline underline-offset-4">
              {auth.password.codeInstead}
            </Link>
          </div>
        </Card>
      </div>
    </PageShell>
  );
}
