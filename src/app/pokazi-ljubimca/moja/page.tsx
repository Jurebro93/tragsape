import type { Metadata } from "next";
import { Suspense } from "react";
import { OwnPhotoView } from "@/components/pet-gallery/own-photo";
import { PageShell } from "@/components/site-chrome";
import { petGallery } from "@/messages/hr/pet-gallery";
import { petPhotos } from "@/messages/hr/pet-photos";
import { getOwnPhoto } from "@/server/pet-gallery";
import { hideCommentAction, publishOwnPhotoAction } from "./actions";

const t = petGallery.own;

export const metadata: Metadata = { title: t.metaTitle, robots: { index: false, follow: false } };

function Message({ title, children }: { title: string; children: string }) {
  return (
    <>
      <h1 className="text-4xl font-extrabold leading-tight">{title}</h1>
      <p className="text-lg leading-relaxed">{children}</p>
    </>
  );
}

async function Content({ searchParams }: Pick<PageProps<"/pokazi-ljubimca/moja">, "searchParams">) {
  const { kljuc } = await searchParams;
  const token = typeof kljuc === "string" ? kljuc : "";
  const photo = token ? await getOwnPhoto(token) : null;
  if (!photo) {
    return <Message title={petPhotos.withdraw.invalidTitle}>{petPhotos.withdraw.invalid}</Message>;
  }
  if (photo.withdrawn) {
    return <Message title={t.withdrawnTitle}>{t.withdrawn}</Message>;
  }
  return <OwnPhotoView token={token} photo={photo} publish={publishOwnPhotoAction} hide={hideCommentAction} />;
}

/** Stranica s poveznice iz e-maila: vlasnik fotografije ondje je objavi, sakrije komentar ili je povuče. */
export default function OwnPhotoPage(props: PageProps<"/pokazi-ljubimca/moja">) {
  return (
    <PageShell>
      <div className="flex flex-col gap-5 pt-4">
        <Suspense fallback={<h1 className="text-4xl font-extrabold leading-tight">{t.title}</h1>}>
          <Content searchParams={props.searchParams} />
        </Suspense>
      </div>
    </PageShell>
  );
}
