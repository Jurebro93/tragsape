import type { Metadata } from "next";
import { Suspense, type ReactNode } from "react";
import { ActionButton, ActionForm } from "@/components/admin/action-form";
import { Badge, EmptyState, FilterTabs, LoadingBlock, Note, PageHeader, Pagination, RowLink, Section } from "@/components/admin/ui";
import { Field, Input } from "@/components/ui/field";
import { formatDateTime } from "@/lib/format";
import { galleryPhotoPath } from "@/lib/pet-gallery";
import type { PetPhotoStatus } from "@/lib/pet-photos";
import { fill, plural } from "@/lib/text";
import { meadow } from "@/messages/hr/meadow";
import { petPhotos } from "@/messages/hr/pet-photos";
import { loadAttention } from "@/server/admin/attention";
import {
  GALLERY_FILTERS,
  loadGalleryPhotos,
  loadPetPhotos,
  parseGalleryFilter,
  parsePetPhotoStatus,
  PET_PHOTO_DECISIONS,
  type AdminGalleryComment,
  type AdminGalleryPhoto,
  type AdminPetPhoto,
  type GalleryFilter,
  type OpenReports,
  type PetPhotoCard,
} from "@/server/admin/pet-photos";
import { firstParam, pageCount, pageParam } from "@/server/admin/queries";
import { requireAdmin } from "@/server/auth";
import {
  approvePetCommentAction,
  decidePetPhotoAction,
  deletePetCommentAction,
  markPetPhotoPostedAction,
  setPetPhotoVisibilityAction,
} from "./actions";

const t = petPhotos.admin;
const g = t.gallery;

/** Kartice redom kojim fotografija putuje na društvene mreže. */
const TABS: PetPhotoStatus[] = ["new", "approved", "posted", "rejected", "withdrawn"];

export const metadata: Metadata = { title: t.title };

// ---------------------------------------------------------------------------------------------
// Zajedničko
// ---------------------------------------------------------------------------------------------

function Photo({ photo }: { photo: PetPhotoCard }) {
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

/** Kartica fotografije: slika, ime, rečenica i kontakt, pa ono što vrijedi samo za taj dio. */
function PhotoCard({ photo, badges, children }: { photo: PetPhotoCard; badges?: ReactNode; children: ReactNode }) {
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
            {badges}
          </span>
        </div>
        {photo.sentence ? <p className="text-lg leading-relaxed [overflow-wrap:anywhere]">„{photo.sentence}”</p> : null}
        <p className="text-sm text-plum-soft [overflow-wrap:anywhere]">
          {fill(t.received, { date: formatDateTime(photo.createdAt) })}
          {photo.email ? ` · ${photo.email}` : ""}
        </p>
        {children}
      </div>
    </li>
  );
}

function Consent({ text, at }: { text: string; at: string }) {
  return (
    <details className="text-sm text-plum-soft">
      <summary className="min-h-11 cursor-pointer content-center font-bold">{fill(t.consent, { date: formatDateTime(at) })}</summary>
      <p>{text}</p>
    </details>
  );
}

// ---------------------------------------------------------------------------------------------
// Na stranici
// ---------------------------------------------------------------------------------------------

function galleryHref(filter: GalleryFilter, page = 1): string {
  const params = new URLSearchParams();
  if (filter !== "all") params.set("prikaz", filter);
  if (page > 1) params.set("stranica", String(page));
  const query = params.toString();
  return query ? `/admin/fotografije?${query}` : "/admin/fotografije";
}

function Reports({ reports }: { reports: OpenReports }) {
  if (reports.total === 0) {
    return null;
  }
  const reasons = reports.reasons.map(({ reason, count }) => {
    const label = (g.reasons as Record<string, string>)[reason] ?? reason;
    return count > 1 ? `${label} (${count})` : label;
  });
  return (
    <p className="flex flex-wrap items-center gap-2 text-[15px]">
      <Badge tone="bad">{plural(reports.total, g.reports)}</Badge>
      {reasons.join(", ")}
    </p>
  );
}

function Comment({ comment }: { comment: AdminGalleryComment }) {
  return (
    <li className="flex flex-col items-start gap-2 border-t border-line py-3 first:border-t-0">
      <p className="flex flex-wrap items-center gap-2 text-sm text-plum-soft">
        <span className="font-bold text-plum [overflow-wrap:anywhere]">{comment.author}</span>
        {formatDateTime(comment.createdAt)}
        {comment.hidden ? <Badge tone="warn">{comment.ownerHidden ? g.comments.ownerHidden : g.comments.hidden}</Badge> : null}
      </p>
      <p className="whitespace-pre-line [overflow-wrap:anywhere]">{comment.text}</p>
      <Reports reports={comment.reports} />
      <div className="flex flex-wrap items-start gap-3">
        {!comment.ownerHidden && (comment.hidden || comment.reports.total > 0) ? (
          <ActionButton action={approvePetCommentAction.bind(null, comment.id)} label={comment.hidden ? g.restore : g.ok} />
        ) : null}
        <ActionButton
          action={deletePetCommentAction.bind(null, comment.id)}
          label={g.comments.delete}
          confirm={g.comments.deleteConfirm}
          danger
        />
      </div>
    </li>
  );
}

const GALLERY_TONES = { visible: "good", hidden: "warn", none: "neutral" } as const;

/** Dok odluka čeka, nude se oba ishoda; inače samo onaj koji nešto mijenja. */
function VisibilityButtons({ photo }: { photo: AdminGalleryPhoto }) {
  const hidden = photo.gallery === "hidden";
  const pending = photo.unreviewed || photo.reports.total > 0;
  return (
    <div className="flex flex-wrap items-start gap-3">
      {hidden || pending ? (
        <ActionButton
          action={setPetPhotoVisibilityAction.bind(null, photo.id, "visible")}
          label={hidden ? (photo.shown ? g.restore : g.show) : g.ok}
          variant={pending ? "primary" : "secondary"}
        />
      ) : null}
      {!hidden || pending ? (
        <ActionButton
          action={setPetPhotoVisibilityAction.bind(null, photo.id, "hidden")}
          label={hidden ? g.keepHidden : g.hide}
        />
      ) : null}
    </div>
  );
}

function GalleryCard({ photo }: { photo: AdminGalleryPhoto }) {
  return (
    <PhotoCard photo={photo} badges={<Badge tone={GALLERY_TONES[photo.gallery]}>{g.status[photo.gallery]}</Badge>}>
      <Reports reports={photo.reports} />
      {photo.gallery === "none" ? (
        <Note>
          {g.noConsent} {photo.invitedAt ? fill(g.invited, { date: formatDateTime(photo.invitedAt) }) : g.notInvited}
        </Note>
      ) : (
        <>
          {photo.unreviewed && photo.reports.total === 0 ? <Note>{g.unreviewed}</Note> : null}
          <VisibilityButtons photo={photo} />
        </>
      )}
      <div className="flex flex-wrap items-center gap-x-5">
        {photo.gallery === "visible" ? (
          <RowLink href={galleryPhotoPath(photo.no)} external>
            {g.open}
          </RowLink>
        ) : null}
        {photo.waitsForSocial ? (
          <RowLink href={`/admin/fotografije?stanje=new#fotografija-${photo.id}`}>{g.decideSocial}</RowLink>
        ) : null}
        <RowLink href={photo.withdrawPath} external>
          {t.withdraw}
        </RowLink>
      </div>
      {photo.comments.length > 0 ? (
        <details className="w-full" open={photo.comments.some((comment) => comment.reports.total > 0)}>
          <summary className="min-h-11 cursor-pointer content-center font-bold">
            {plural(photo.comments.length, g.comments.count)}
          </summary>
          <ul className="flex flex-col">
            {photo.comments.map((comment) => (
              <Comment key={comment.id} comment={comment} />
            ))}
          </ul>
        </details>
      ) : null}
      {photo.consent ? (
        <>
          <p className="text-sm text-plum-soft">{photo.social ? g.social.yes : g.social.no}</p>
          <Consent text={photo.consent.text} at={photo.consent.at} />
        </>
      ) : null}
    </PhotoCard>
  );
}

async function Gallery({ filter, page }: { filter: GalleryFilter; page: number }) {
  const [{ photos, total }, { petPhotos: waiting }] = await Promise.all([loadGalleryPhotos(filter, page), loadAttention()]);
  return (
    <>
      <FilterTabs
        items={GALLERY_FILTERS.map((item) => ({
          href: galleryHref(item),
          label: item === "waiting" && waiting > 0 ? `${g.filters[item]} (${waiting})` : g.filters[item],
          current: item === filter,
        }))}
      />
      <Section title={g.filters[filter]} description={g.about[filter]}>
        {photos.length === 0 ? (
          <EmptyState>{g.empty[filter]}</EmptyState>
        ) : (
          <ul className="flex flex-col gap-4">
            {photos.map((photo) => (
              <GalleryCard key={photo.id} photo={photo} />
            ))}
          </ul>
        )}
      </Section>
      <Pagination page={page} pages={pageCount(total)} hrefFor={(target) => galleryHref(filter, target)} />
    </>
  );
}

// ---------------------------------------------------------------------------------------------
// Za društvene mreže
// ---------------------------------------------------------------------------------------------

function decisionLabel(from: PetPhotoStatus, to: PetPhotoStatus): string {
  if (to === "rejected") return t.reject;
  if (to === "new") return t.reopen;
  return from === "posted" ? t.unpost : t.approve;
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

function SocialActions({ photo }: { photo: AdminPetPhoto }) {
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

async function Social({ status }: { status: PetPhotoStatus }) {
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
              <PhotoCard key={photo.id} photo={photo}>
                <PostInfo photo={photo} />
                <SocialActions photo={photo} />
                <Consent text={photo.consentText} at={photo.consentedAt} />
              </PhotoCard>
            ))}
          </ul>
        )}
      </Section>
    </>
  );
}

/** `?stanje=` otvara dio za društvene mreže (adrese su već u poslanim dojavama), inače galerija. */
async function Photos({ searchParams }: Pick<PageProps<"/admin/fotografije">, "searchParams">) {
  await requireAdmin("/admin/fotografije");
  const params = await searchParams;
  const state = firstParam(params.stanje);
  const social = state !== "";
  return (
    <>
      <FilterTabs
        label={t.parts.label}
        items={[
          { href: "/admin/fotografije", label: t.parts.gallery, current: !social },
          { href: "/admin/fotografije?stanje=new", label: t.parts.social, current: social },
        ]}
      />
      {social ? (
        <Social status={parsePetPhotoStatus(state)} />
      ) : (
        <Gallery filter={parseGalleryFilter(firstParam(params.prikaz))} page={pageParam(params.stranica)} />
      )}
    </>
  );
}

export default function AdminPetPhotosPage(props: PageProps<"/admin/fotografije">) {
  return (
    <>
      <PageHeader title={t.title} intro={t.intro} />
      <Suspense fallback={<LoadingBlock className="h-40" />}>
        <Photos searchParams={props.searchParams} />
      </Suspense>
    </>
  );
}
