"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { checkPostUrl, type PetPhotoStatus } from "@/lib/pet-photos";
import { petPhotos } from "@/messages/hr/pet-photos";
import { formText, isUuid, type AdminActionState } from "@/server/admin/forms";
import { decidePetPhoto, markPetPhotoPosted, parsePetPhotoStatus } from "@/server/admin/pet-photos";
import { requireAdmin } from "@/server/auth";
import { notifyPosted } from "@/server/pet-photos";
import { createSessionClient } from "@/server/supabase/session";

const t = petPhotos.admin.errors;

/** Odobri, odbij ili vrati fotografiju. Mijenja se kroz RLS, kao admin. */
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
