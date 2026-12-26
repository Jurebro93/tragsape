import type { Metadata } from "next";
import { Suspense } from "react";
import { WithdrawForm, WithdrawIntro } from "@/components/pet-photos/withdraw-form";
import { PageShell } from "@/components/site-chrome";
import { petPhotos } from "@/messages/hr/pet-photos";
import { withdrawPhotoAction } from "./actions";

export const metadata: Metadata = { title: petPhotos.withdraw.metaTitle, robots: { index: false, follow: false } };

async function Form({ searchParams }: Pick<PageProps<"/pokazi-ljubimca/povuci">, "searchParams">) {
  const { kljuc } = await searchParams;
  return <WithdrawForm token={typeof kljuc === "string" ? kljuc : ""} action={withdrawPhotoAction} />;
}

export default function WithdrawPhotoPage(props: PageProps<"/pokazi-ljubimca/povuci">) {
  return (
    <PageShell>
      <div className="flex flex-col items-start gap-5 pt-4">
        <Suspense fallback={<WithdrawIntro />}>
          <Form searchParams={props.searchParams} />
        </Suspense>
      </div>
    </PageShell>
  );
}
