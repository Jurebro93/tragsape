import type { Metadata } from "next";
import type { Route } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { deleteDraftAction, startDraftAction } from "@/app/izradi/actions";
import { AttributedLink } from "@/components/attributed-link";
import { FREE_EXAMPLE_HREF } from "@/components/examples/free-example";
import { ArrowRightIcon } from "@/components/icons";
import { ConfirmDelete } from "@/components/owner/confirm-delete";
import { Card } from "@/components/ui/card";
import { WizardFrame } from "@/components/wizard/frame";
import { PetBasicsForm } from "@/components/wizard/pet-basics-form";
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
    <Card className="flex flex-col gap-2 bg-butter">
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
    <WizardFrame step={1} heading={wizard.pet.heading}>
      <PageBeacon page="/izradi" />
      <div className="-mt-2 flex flex-col gap-1.5 text-plum-soft">
        <p className="leading-snug sm:leading-normal">{wizard.pet.intro}</p>
        <p className="text-sm sm:text-[15px]">
          {wizard.pet.emailNote}{" "}
          {/* Površina za dodir je viša od retka (44 px), a redak zbog nje ne raste. */}
          <AttributedLink
            href={FREE_EXAMPLE_HREF}
            className="relative whitespace-nowrap font-semibold underline underline-offset-4 after:absolute after:-inset-x-1 after:-inset-y-3"
          >
            {wizard.pet.example}
          </AttributedLink>
        </p>
      </div>
      <Suspense fallback={null}>
        <ExistingDrafts />
      </Suspense>
      <PetBasicsForm action={startDraftAction} withAttribution trackStart compact prefillFromHash />
    </WizardFrame>
  );
}
