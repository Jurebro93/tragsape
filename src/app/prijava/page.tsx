import type { Metadata, Route } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { switchAccountAction } from "@/app/prijava/actions";
import { EmailCodeForm } from "@/components/auth/email-code-form";
import { PageShell } from "@/components/site-chrome";
import { Button, buttonClass } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { withNextPath } from "@/lib/site-path";
import { fill } from "@/lib/text";
import { auth } from "@/messages/hr/auth";
import { getViewer, safeNextPath } from "@/server/auth";

export const metadata: Metadata = { title: auth.signIn.title, robots: { index: false } };

async function SignIn({ searchParams }: Pick<PageProps<"/prijava">, "searchParams">) {
  const params = await searchParams;
  const next = safeNextPath(typeof params.dalje === "string" ? params.dalje : null);
  const viewer = await getViewer();
  if (viewer && !viewer.isAnonymous) {
    // Bez izričite adrese nastavka nema što birati; s njom (npr. poveznica za admin) preglednik
    // može biti prijavljen drugim računom, pa se nudi odjava umjesto tihog preusmjeravanja.
    if (typeof params.dalje !== "string") {
      redirect(next);
    }
    return (
      <Card className="flex flex-col gap-4">
        <p className="[overflow-wrap:anywhere]">{fill(auth.signedIn.body, { email: viewer.email ?? "" })}</p>
        <Link href={next as Route} className={buttonClass("primary", "lg")}>
          {auth.signedIn.continue}
        </Link>
        <form action={switchAccountAction} className="flex flex-col">
          <input type="hidden" name="next" value={next} />
          <Button type="submit" variant="secondary">
            {auth.signedIn.switch}
          </Button>
        </form>
      </Card>
    );
  }
  return (
    <Card className="flex flex-col gap-4">
      {params.greska === "poveznica" ? (
        <p className="rounded-2xl bg-butter px-4 py-3 text-[15px] font-medium" role="alert">
          {auth.link.invalid}
        </p>
      ) : null}
      <EmailCodeForm next={next} />
      <Link
        href={withNextPath("/prijava/lozinka", typeof params.dalje === "string" ? next : "")}
        className="inline-flex min-h-11 items-center self-start text-[15px] font-bold text-teal underline underline-offset-4"
      >
        {auth.password.link}
      </Link>
    </Card>
  );
}

export default function SignInPage(props: PageProps<"/prijava">) {
  return (
    <PageShell>
      <div className="flex flex-col gap-5">
        <div className="flex flex-col gap-2">
          <h1 className="text-4xl font-extrabold">{auth.signIn.title}</h1>
          <p className="text-plum-soft">{auth.signIn.intro}</p>
        </div>
        <Suspense fallback={<Card className="min-h-48" />}>
          <SignIn searchParams={props.searchParams} />
        </Suspense>
      </div>
    </PageShell>
  );
}
