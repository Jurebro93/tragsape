import type { Route } from "next";
import Link from "next/link";
import type { ReactNode } from "react";

/** Zaglavlje stranica imenika: povratak, naslov, uvod. */
export function DirectoryHeader({
  back,
  title,
  lead,
  children,
}: {
  back: { href: string; label: string };
  title: string;
  lead: string;
  children?: ReactNode;
}) {
  return (
    <div className="rounded-b-[40px] bg-butter">
      <header className="mx-auto flex w-full max-w-5xl flex-col items-start gap-4 px-5 pb-10 pt-6">
        <Link href={back.href as Route} className="flex min-h-11 items-center text-[15px] font-semibold">
          ← {back.label}
        </Link>
        <h1 className="text-4xl font-extrabold leading-[1.05] sm:text-5xl">{title}</h1>
        <p className="max-w-2xl text-lg leading-relaxed">{lead}</p>
        {children}
      </header>
    </div>
  );
}

/** JSON-LD bez opasnosti da tekst zatvori oznaku script. */
export function JsonLd({ data }: { data: object }) {
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, "\\u003c") }} />;
}
