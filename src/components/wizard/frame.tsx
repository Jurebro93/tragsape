import Link from "next/link";
import type { Route } from "next";
import type { ReactNode } from "react";
import { PageShell } from "@/components/site-chrome";
import { cn } from "@/lib/cn";
import { fill } from "@/lib/text";
import { wizard } from "@/messages/hr/wizard";

/** Okvir koraka izrade: naslov, pokazivač koraka i sadržaj. */
export function WizardFrame({
  step,
  memorialId,
  heading,
  children,
}: {
  step: 1 | 2 | 3;
  memorialId?: string;
  heading: string;
  children: ReactNode;
}) {
  const paths = memorialId
    ? [`/izradi/${memorialId}/ljubimac`, `/izradi/${memorialId}/prica`, `/izradi/${memorialId}/pregled`]
    : null;
  return (
    <PageShell>
      {/* Na mobitelu je vrh zbijen: polje Ime mora biti vidljivo i dok je otvorena obavijest o kolačićima. */}
      <div className="flex flex-col gap-4 sm:gap-6">
        <div className="flex flex-col gap-1.5 sm:gap-3">
          {/* Na mobitelu isto kažu crte s nazivima koraka ispod; čitač zaslona redak i dalje pročita. */}
          <p className="sr-only text-[13px] font-bold uppercase tracking-[0.08em] text-terracotta-deep sm:not-sr-only">
            {fill(wizard.stepOf, { n: step })}
          </p>
          <ol className="flex gap-2" aria-label={wizard.title}>
            {wizard.steps.map((label, index) => {
              const number = index + 1;
              const active = number === step;
              const content = (
                <>
                  <span
                    className={cn("h-2 w-full rounded-full", number <= step ? "bg-terracotta" : "bg-line")}
                    aria-hidden="true"
                  />
                  <span className={cn("text-[13px]", active ? "font-bold text-plum" : "text-plum-soft")}>{label}</span>
                </>
              );
              return (
                <li key={label} className="flex-1" aria-current={active ? "step" : undefined}>
                  {paths && number < step ? (
                    <Link href={paths[index] as Route} className="flex min-h-11 flex-col gap-1.5 no-underline">
                      {content}
                    </Link>
                  ) : (
                    <span className="flex min-h-11 flex-col gap-1.5">{content}</span>
                  )}
                </li>
              );
            })}
          </ol>
          {/* Prvi korak nosi najduži naslov: veličina prati širinu, da i na mobitelu od 320 px ostane u jednom retku. */}
          <h1 className={cn("font-extrabold leading-tight", step === 1 ? "text-[clamp(1.25rem,6.6vw,2.25rem)]" : "text-4xl")}>
            {heading}
          </h1>
        </div>
        {children}
      </div>
    </PageShell>
  );
}
