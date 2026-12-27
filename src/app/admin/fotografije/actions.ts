"use server";

import { refresh, updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { checkPostUrl, type PetPhotoStatus } from "@/lib/pet-photos";
import { petPhotos } from "@/messages/hr/pet-photos";
import { formText, isUuid, type AdminActionState } from "@/server/admin/forms";
import {
  approvePetComment,
  decidePetPhoto,
  deletePetComment,
  markPetPhotoPosted,
  parsePetPhotoStatus,
  setPetPhotoVisibility,
  type GalleryVisibility,
  type PetPhotoChange,
} from "@/server/admin/pet-photos";
import { requireAdmin } from "@/server/auth";
import { GALLERY_TAG, notifyPublished } from "@/server/pet-gallery";
import { notifyPosted } from "@/server/pet-photos";
import { createSessionClient } from "@/server/supabase/session";

const t = petPhotos.admin.errors;

/** Promjena u galeriji vidi se odmah i posjetiteljima; `updateTag` briše predmemoriju, a `refresh` crta admin iznova. */
function galleryChanged(result: PetPhotoChange): AdminActionState {
  if (result !== "ok") {
    return { error: t[result] };
  }
  updateTag(GALLERY_TAG);
  refresh();
  return { error: null, done: true };
}

/** „Sakrij”, „Vrati” i „U redu je” za fotografiju; svaka odluka zatvara njezine prijave. */
export async function setPetPhotoVisibilityAction(
  id: string,
  status: GalleryVisibility,
  _previous: AdminActionState,
  _formData: FormData,
): Promise<AdminActionState> {
  await requireAdmin("/admin/fotografije");
  if (!isUuid(id) || (status !== "visible" && status !== "hidden")) {
    return { error: t.failed };
  }
  const result = await setPetPhotoVisibility(await createSessionClient(), id, status);
  if (result === "ok" && status === "visible") {
    // Vlasniku fotografije javlja samo prvi put; onome tko već zna da je vidljiva ne šalje ništa.
    await notifyPublished(id);
  }
  return galleryChanged(result);
}

/** „U redu je” i „Vrati” za komentar. */
export async function approvePetCommentAction(
  id: string,
  _previous: AdminActionState,
  _formData: FormData,
): Promise<AdminActionState> {
  await requireAdmin("/admin/fotografije");
  if (!isUuid(id)) {
    return { error: t.failed };
  }
  return galleryChanged(await approvePetComment(await createSessionClient(), id));
}

/** Briše komentar i njegove prijave. */
export async function deletePetCommentAction(
  id: string,
  _previous: AdminActionState,
  _formData: FormData,
): Promise<AdminActionState> {
  await requireAdmin("/admin/fotografije");
  if (!isUuid(id)) {
    return { error: t.failed };
  }
  return galleryChanged(await deletePetComment(await createSessionClient(), id));
}

/** Odluka za društvene mreže: odobri, odbij ili vrati. Mijenja se kroz RLS, kao admin; galeriju ne dira. */
export async function decidePetPhotoAction(
  id: string,
  from: PetPhotoStatus,
  to: PetPhotoStatus,
  _previous: AdminActionState,
  _formData: FormData,
): Promise<AdminActionState> {
  await requireAdmin("/admin/fotografije");
  if (!isUuid(id)) {
    return { error: t.failed };
  }
  const result = await decidePetPhoto(await createSessionClient(), id, parsePetPhotoStatus(from), parsePetPhotoStatus(to));
  if (result !== "ok") {
    return { error: t[result] };
  }
  refresh();
  return { error: null, done: true };
}

/**
 * „Objavljeno je”: sprema adresu objave i odmah šalje e-mail pošiljatelju. Ishod slanja vidi se uz fotografiju
 * među objavljenima, pa admin ide onamo; e-mail koji nije otišao ponavlja dnevni posao.
 */
export async function markPetPhotoPostedAction(
  id: string,
  _previous: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  await requireAdmin("/admin/fotografije");
  const post = checkPostUrl(formText(formData, "postUrl"));
  if (!post.ok) {
    return { error: t.url };
  }
  if (!isUuid(id)) {
    return { error: t.failed };
  }
  const result = await markPetPhotoPosted(await createSessionClient(), id, post.url);
  if (result !== "ok") {
    return { error: t[result] };
  }
  await notifyPosted(id);
  redirect(`/admin/fotografije?stanje=posted#fotografija-${id}`);
}
