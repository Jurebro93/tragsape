import type { Metadata } from "next";
import { Suspense } from "react";
import { ActionButton, ActionForm } from "@/components/admin/action-form";
import { Badge, EmptyState, FilterTabs, LoadingBlock, Note, PageHeader, RowLink, Section } from "@/components/admin/ui";
import { Field, Input } from "@/components/ui/field";
import { formatDateTime } from "@/lib/format";
import type { PetPhotoStatus } from "@/lib/pet-photos";
import { fill } from "@/lib/text";
import { meadow } from "@/messages/hr/meadow";
import { petPhotos } from "@/messages/hr/pet-photos";
import { loadPetPhotos, parsePetPhotoStatus, PET_PHOTO_DECISIONS, type AdminPetPhoto } from "@/server/admin/pet-photos";
import { firstParam } from "@/server/admin/queries";
import { requireAdmin } from "@/server/auth";
import { decidePetPhotoAction, markPetPhotoPostedAction } from "./actions";

const t = petPhotos.admin;

/** Kartice redom kojim fotografija putuje. */
const TABS: PetPhotoStatus[] = ["new", "approved", "posted", "rejected", "withdrawn"];

export const metadata: Metadata = { title: t.title };

function decisionLabel(from: PetPhotoStatus, to: PetPhotoStatus): string {
  if (to === "rejected") return t.reject;
  if (to === "new") return t.reopen;
  return from === "posted" ? t.unpost : t.approve;
}

function Photo({ photo }: { photo: AdminPetPhoto }) {
  if (!photo.images) {
    return <EmptyState>{t.noPhoto}</EmptyState>;
  }
  return (
    <div className="flex flex-col items-start gap-1">
      <a href={photo.images.full} target="_blank" rel="noopener noreferrer" aria-label={fill(t.openFull, { name: photo.petName })}>
        {/* Privremena potpisana adresa iz privatnog spremnika, pa bez next/image. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={photo.images.medium}
          alt={fill(t.photoAlt, { name: photo.petName })}
          width={photo.width}
          height={photo.height}
          loading="lazy"
          className="h-auto max-h-[70vh] w-auto max-w-full rounded-2xl bg-vanilla"
        />
      </a>
      <a href={photo.images.download} className="inline-flex min-h-11 items-center font-bold underline underline-offset-4">
        {t.download}
      </a>
    </div>
  );
}

/** Adresa objave i ishod e-maila, za objavljenu fotografiju i povučenu koja je bila objavljena. */
function PostInfo({ photo }: { photo: AdminPetPhoto }) {
  if (!photo.postUrl || !photo.postedAt) {
    return null;
  }
  return (
    <div className="flex flex-col items-start gap-1 text-[15px]">
      <RowLink href={photo.postUrl} external>
        {t.post.open}
      </RowLink>
      <p>
        {fill(t.post.date, { date: formatDateTime(photo.postedAt) })}
        {photo.notifiedAt ? ` · ${fill(t.post.notified, { date: formatDateTime(photo.notifiedAt) })}` : ""}
      </p>
      {photo.status === "posted" && !photo.notifiedAt ? <Note>{t.post.notNotified}</Note> : null}
    </div>
  );
}

function Actions({ photo }: { photo: AdminPetPhoto }) {
  if (photo.status === "withdrawn") {
    return null;
  }
  return (
    <>
      {photo.status === "approved" ? (
        <ActionForm
          action={markPetPhotoPostedAction.bind(null, photo.id)}
          submitLabel={t.post.submit}
          pendingLabel={t.post.sending}
          className="rounded-2xl bg-vanilla p-4"
        >
          <Field
            label={t.post.label}
            htmlFor={`objava-${photo.id}`}
            hint={
              photo.notifiedAt
                ? fill(t.post.hintSent, { date: formatDateTime(photo.notifiedAt) })
                : fill(t.post.hint, { email: photo.email ?? "" })
            }
          >
            <Input id={`objava-${photo.id}`} name="postUrl" type="url" required maxLength={500} placeholder={t.post.placeholder} autoComplete="off" />
          </Field>
        </ActionForm>
      ) : null}
      <div className="flex flex-wrap items-start gap-3">
        {PET_PHOTO_DECISIONS[photo.status].map((to) => (
          <ActionButton
            key={to}
            action={decidePetPhotoAction.bind(null, photo.id, photo.status, to)}
            label={decisionLabel(photo.status, to)}
            variant={photo.status === "new" && to === "approved" ? "primary" : "secondary"}
            confirm={photo.status === "posted" ? t.unpostConfirm : undefined}
          />
        ))}
      </div>
      <RowLink href={photo.withdrawPath} external>
        {t.withdraw}
      </RowLink>
    </>
  );
}

function PhotoCard({ photo }: { photo: AdminPetPhoto }) {
  return (
    <li
      id={`fotografija-${photo.id}`}
      className="grid scroll-mt-6 gap-4 rounded-2xl border border-line bg-white p-4 md:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] md:items-start md:gap-6"
    >
      <Photo photo={photo} />
      <div className="flex min-w-0 flex-col items-start gap-3">
        <div className="flex flex-col items-start gap-1.5">
          <h3 className="font-display text-2xl font-extrabold [overflow-wrap:anywhere]">{photo.petName}</h3>
          <span className="flex flex-wrap items-center gap-2 text-[15px]">
            {meadow.species[photo.species]}
            <Badge tone={photo.living ? "good" : "neutral"}>{photo.living ? t.living : t.gone}</Badge>
          </span>
        </div>
        {photo.sentence ? <p className="text-lg leading-relaxed [overflow-wrap:anywhere]">„{photo.sentence}”</p> : null}
        <p className="text-sm text-plum-soft [overflow-wrap:anywhere]">
          {fill(t.received, { date: formatDateTime(photo.createdAt) })}
          {photo.email ? ` · ${photo.email}` : ""}
        </p>
        <PostInfo photo={photo} />
        <Actions photo={photo} />
        <details className="text-sm text-plum-soft">
          <summary className="min-h-11 cursor-pointer content-center font-bold">
            {fill(t.consent, { date: formatDateTime(photo.consentedAt) })}
          </summary>
          <p>{photo.consentText}</p>
        </details>
      </div>
    </li>
  );
}

async function List({ searchParams }: Pick<PageProps<"/admin/fotografije">, "searchParams">) {
  await requireAdmin("/admin/fotografije");
  const status = parsePetPhotoStatus(firstParam((await searchParams).stanje));
  const photos = await loadPetPhotos(status);
  return (
    <>
      <FilterTabs
        items={TABS.map((item) => ({
          href: `/admin/fotografije?stanje=${item}`,
          label: t.filters[item],
          current: item === status,
        }))}
      />
      {status === "new" || status === "approved" ? <Note>{t.reminder}</Note> : null}
      <Section title={t.filters[status]} description={t.about[status]}>
        {photos.length === 0 ? (
          <EmptyState>{t.empty}</EmptyState>
        ) : (
          <ul className="flex flex-col gap-4">
            {photos.map((photo) => (
              <PhotoCard key={photo.id} photo={photo} />
            ))}
          </ul>
        )}
      </Section>
    </>
  );
}

export default function AdminPetPhotosPage(props: PageProps<"/admin/fotografije">) {
  return (
    <>
      <PageHeader title={t.title} intro={t.intro} />
      <Suspense fallback={<LoadingBlock className="h-40" />}>
        <List searchParams={props.searchParams} />
      </Suspense>
    </>
  );
}
