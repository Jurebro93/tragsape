import type { Metadata } from "next";
import type { Route } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { deleteDraftAction, startDraftAction } from "@/app/izradi/actions";
import { ArrowRightIcon } from "@/components/icons";
import { ConfirmDelete } from "@/components/owner/confirm-delete";
import { SiteFooter, SiteHeader } from "@/components/site-chrome";
import { StartForm } from "@/components/start/start-form";
import { Card } from "@/components/ui/card";
import { isRemovableDraft } from "@/lib/memorial";
import { fill } from "@/lib/text";
import { wizard } from "@/messages/hr/wizard";
import { listMyMemorials } from "@/server/memorials/access";
import { PageBeacon } from "@/components/page-beacon";

export const metadata: Metadata = {
  title: wizard.meta.title,
  description: wizard.meta.description,
};

const stepPaths = ["ljubimac", "prica", "pregled"];

/** Započeti nacrti ovog posjetitelja. Čita sesiju, pa se učitava nakon statičnog dijela stranice. */
async function ExistingDrafts() {
  const drafts = (await listMyMemorials()).filter((memorial) => memorial.status === "draft");
  if (drafts.length === 0) {
    return null;
  }
  return (
    <Card className="flex flex-col gap-2">
      <h2 className="text-xl font-extrabold">{wizard.drafts.title}</h2>
      <ul className="flex flex-col">
        {drafts.map((draft) => (
          <li key={draft.id}>
            <Link
              href={`/izradi/${draft.id}/${stepPaths[Math.min(draft.draftStep, 3) - 1]}` as Route}
              className="flex min-h-12 items-center justify-between gap-3 font-semibold text-plum no-underline hover:underline"
            >
              <span>{draft.name || wizard.drafts.untitled}</span>
              <span className="inline-flex items-center gap-1 text-teal">
                {wizard.drafts.continue}
                <ArrowRightIcon size={18} />
              </span>
            </Link>
            {isRemovableDraft(draft) ? (
              <ConfirmDelete
                action={deleteDraftAction.bind(null, draft.id)}
                label={wizard.drafts.remove}
                question={fill(wizard.drafts.removeQuestion, { name: draft.name || wizard.drafts.untitled })}
              />
            ) : null}
          </li>
        ))}
      </ul>
    </Card>
  );
}

export default function CreatePage() {
  return (
    <>
      <SiteHeader tone="butter" />
      <main className="w-full flex-1 rounded-b-[40px] bg-butter">
        <PageBeacon page="/izradi" />
        <StartForm
          action={startDraftAction}
          drafts={
            <Suspense fallback={null}>
              <ExistingDrafts />
            </Suspense>
          }
        />
      </main>
      <SiteFooter />
    </>
  );
}
