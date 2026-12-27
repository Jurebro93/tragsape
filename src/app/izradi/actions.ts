"use server";

import { refresh, updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { readAttribution } from "@/lib/attribution";
import type { ActionState } from "@/components/owner/types";
import { latestDay } from "@/lib/format";
import { PAID_PHOTO_LIMIT } from "@/lib/memorial";
import { chosenSpecies } from "@/lib/species";
import { parseDateParts, parseStoryPatch, petBasicsSchema, type StoryErrors } from "@/lib/validation";
import { common } from "@/messages/hr/common";
import { validation } from "@/messages/hr/validation";
import { wizard } from "@/messages/hr/wizard";
import { ensureViewer, getViewer } from "@/server/auth";
import { MEADOW_TAG } from "@/server/meadow";
import { memorialTags } from "@/server/memorials/access";
import { removePhotoFiles } from "@/server/memorials/photos";
import { actionIpHash, withinRateLimit } from "@/server/public/visitor";
import { attachPublishEmail } from "@/server/publish-email";
import { createSessionClient } from "@/server/supabase/session";

export type BasicsState = {
  errors: Partial<Record<"name" | "species" | "breed" | "birth" | "death" | "form", string>>;
};

function readBasics(formData: FormData) {
  const parsed = petBasicsSchema.safeParse({
    name: formData.get("name") ?? "",
    species: chosenSpecies(String(formData.get("species") ?? ""), String(formData.get("species_other") ?? "")),
    breed: formData.get("breed") ?? "",
    sex: formData.get("sex") ?? "",
  });
  const birth = parseDateParts({
    day: String(formData.get("birth_day") ?? ""),
    month: String(formData.get("birth_month") ?? ""),
    year: String(formData.get("birth_year") ?? ""),
  });
  const death = parseDateParts({
    day: String(formData.get("death_day") ?? ""),
    month: String(formData.get("death_month") ?? ""),
    year: String(formData.get("death_year") ?? ""),
  });
  const errors: BasicsState["errors"] = {};
  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      const field = issue.path[0];
      if (field === "name" || field === "species" || field === "breed") {
        errors[field] ??= issue.message;
      }
    }
  }
  if ("error" in birth) {
    errors.birth = birth.error;
  }
  if ("error" in death) {
    errors.death = death.error;
  }
  if (!("error" in birth) && !("error" in death) && birth.date && death.date && birth.date > latestDay(death.date, death.precision)) {
    errors.death = wizard.pet.datesOrder;
  }
  if (Object.keys(errors).length > 0 || !parsed.success || "error" in birth || "error" in death) {
    return { errors };
  }
  return {
    values: {
      name: parsed.data.name,
      species: parsed.data.species,
      breed: parsed.data.breed ?? null,
      sex: parsed.data.sex ?? null,
      birth_date: birth.date,
      birth_precision: birth.precision,
      death_date: death.date,
      death_precision: death.precision,
    },
  };
}

/** Osvježava javnu stranicu ako je spomen već objavljen. */
async function refreshIfPublished(id: string) {
  const supabase = await createSessionClient();
  const { data } = await supabase.from("memorials").select("id, slug, status").eq("id", id).maybeSingle();
  if (data && data.status === "published") {
    for (const tag of memorialTags(data)) {
      updateTag(tag);
    }
    updateTag("sitemap");
    updateTag("livada");
  }
}

/**
 * Koliko novih anonimnih sesija smije otvoriti jedna adresa na sat. Supabase broji anonimne prijave po
 * adresi, a sve dolaze s adrese poslužitelja, pa bi jedan posjetitelj inače potrošio kvotu svima.
 * Blago je jer iza iste adrese zna biti cijela mobilna mreža; tko već ima sesiju, ne broji se.
 */
const NEW_SESSIONS_PER_HOUR = 20;

/** Prvi korak za novog posjetitelja: otvara anonimnu sesiju i nacrt, pa sprema osnovne podatke. */
export async function startDraftAction(_previous: BasicsState, formData: FormData): Promise<BasicsState> {
  const basics = readBasics(formData);
  if ("errors" in basics && basics.errors) {
    return { errors: basics.errors };
  }
  if (!(await getViewer()) && !(await withinRateLimit(`nacrt-ip:${await actionIpHash()}`, 3600, NEW_SESSIONS_PER_HOUR))) {
    return { errors: { form: wizard.pet.tooManyStarts } };
  }
  try {
    await ensureViewer();
  } catch (failure) {
    // Poruka u obrascu umjesto stranice greške, da upisano ostane.
    console.error("[izrada] anonimna sesija nije otvorena", failure);
    return { errors: { form: common.errors.generic } };
  }
  const supabase = await createSessionClient();
  const attribution = readAttribution(formData);
  const { data: id, error } = await supabase.rpc("create_memorial_draft", { p_attribution: attribution });
  if (error || !id) {
    const tooMany = error?.message.includes("too_many_drafts");
    return { errors: { form: tooMany ? wizard.pet.tooManyDrafts : common.errors.generic } };
  }
  const { error: updateError } = await supabase
    .from("memorials")
    .update({ ...basics.values, draft_step: 2 })
    .eq("id", id);
  if (updateError) {
    return { errors: { form: common.errors.generic } };
  }
  await supabase.rpc("track_funnel", { p_name: "draft_started", p_memorial_id: id });
  redirect(`/izradi/${id}/prica`);
}

/**
 * Briše vlastiti nacrt koji nikad nije bio objavljen i nema plaćeni paket; ostali se brišu na stranici
 * upravljanja, uz upis imena. Radi i za anonimnog vlasnika. Prvo datoteke, zatim redak.
 */
export async function deleteDraftAction(id: string, _previous: ActionState, _formData: FormData): Promise<ActionState> {
  const viewer = await getViewer();
  if (!viewer) {
    return { error: common.errors.generic };
  }
  const supabase = await createSessionClient();
  const { data: draft } = await supabase
    .from("memorials")
    .select("id")
    .eq("id", id)
    .eq("owner_id", viewer.id)
    .eq("status", "draft")
    .eq("tier", "free")
    .is("published_at", null)
    .maybeSingle();
  if (!draft) {
    return { error: common.errors.generic };
  }
  const { data: photos } = await supabase.from("memorial_photos").select("storage_path").eq("memorial_id", id);
  for (const photo of photos ?? []) {
    await removePhotoFiles(supabase, photo.storage_path);
  }
  const { data, error } = await supabase
    .from("memorials")
    .delete()
    .eq("id", id)
    .eq("status", "draft")
    .eq("tier", "free")
    .select("id");
  if (error || !data || data.length === 0) {
    return { error: common.errors.generic };
  }
  refresh();
  return { error: null, done: true };
}

export async function updateBasicsAction(id: string, _previous: BasicsState, formData: FormData): Promise<BasicsState> {
  const basics = readBasics(formData);
  if ("errors" in basics && basics.errors) {
    return { errors: basics.errors };
  }
  const supabase = await createSessionClient();
  const { data, error } = await supabase
    .from("memorials")
    .update(basics.values)
    .eq("id", id)
    .select("id, status, draft_step");
  if (error || !data || data.length === 0) {
    return { errors: { form: common.errors.generic } };
  }
  if (data[0].draft_step < 2) {
    await supabase.from("memorials").update({ draft_step: 2 }).eq("id", id);
  }
  await refreshIfPublished(id);
  refresh();
  redirect(`/izradi/${id}/prica`);
}

export type SaveResult = { ok: true } | { ok: false; error: string };

/** `fields` postoji kad neka polja nisu prošla provjeru; sva ostala su tada spremljena. */
export type SaveStoryResult = { ok: true } | { ok: false; error: string; fields?: StoryErrors };

/** Sprema dio drugog koraka, polje po polje. Zove se pri napuštanju polja i pri prelasku na pregled. */
export async function saveStoryAction(id: string, patch: unknown): Promise<SaveStoryResult> {
  const { values, errors } = parseStoryPatch(patch);
  const result: SaveStoryResult = Object.keys(errors).length > 0 ? { ok: false, error: validation.fieldsLeft, fields: errors } : { ok: true };
  if (Object.keys(values).length === 0) {
    return result;
  }
  const supabase = await createSessionClient();
  const { data, error } = await supabase.from("memorials").update(values).eq("id", id).select("id");
  if (error || !data || data.length === 0) {
    return { ok: false, error: wizard.story.saveError };
  }
  await refreshIfPublished(id);
  await supabase.rpc("track_funnel", { p_name: "story_saved", p_memorial_id: id });
  return result;
}

export async function goToReviewAction(id: string): Promise<void> {
  const supabase = await createSessionClient();
  await supabase.from("memorials").update({ draft_step: 3 }).eq("id", id);
  await supabase.rpc("track_funnel", { p_name: "step_review", p_memorial_id: id });
  // Bez osvježavanja bi gumb „natrag” u pregledniku vratio obrazac kakav je bio prije spremanja.
  refresh();
  redirect(`/izradi/${id}/pregled`);
}

export async function setCoverAction(memorialId: string, photoId: string): Promise<SaveResult> {
  const supabase = await createSessionClient();
  const { data: photo } = await supabase
    .from("memorial_photos")
    .select("id")
    .eq("id", photoId)
    .eq("memorial_id", memorialId)
    .maybeSingle();
  if (!photo) {
    return { ok: false, error: common.errors.generic };
  }
  const { data, error } = await supabase
    .from("memorials")
    .update({ cover_photo_id: photoId })
    .eq("id", memorialId)
    .select("id");
  if (error || !data || data.length === 0) {
    return { ok: false, error: common.errors.generic };
  }
  await refreshIfPublished(memorialId);
  return { ok: true };
}

/** Opis ispod fotografije (do 200 znakova). Prazan opis se briše. */
export async function setPhotoCaptionAction(memorialId: string, photoId: string, caption: string): Promise<SaveResult> {
  const value = caption.replace(/\s+/g, " ").trim().slice(0, 200);
  const supabase = await createSessionClient();
  const { data, error } = await supabase
    .from("memorial_photos")
    .update({ caption: value === "" ? null : value })
    .eq("id", photoId)
    .eq("memorial_id", memorialId)
    .select("id");
  if (error || !data || data.length === 0) {
    return { ok: false, error: common.errors.generic };
  }
  await refreshIfPublished(memorialId);
  return { ok: true };
}

/**
 * Novi redoslijed fotografija, od prve do zadnje. Tko smije uređivati, odlučuje baza; naslovna se ne mijenja.
 * Uz `atEnd` popis sadrži samo upravo učitane: one idu na kraj, a redoslijed ostalih ostaje kakav je u bazi.
 */
export async function setPhotoOrderAction(memorialId: string, photoIds: string[], atEnd = false): Promise<SaveResult> {
  if (!Array.isArray(photoIds) || photoIds.length > PAID_PHOTO_LIMIT) {
    return { ok: false, error: wizard.story.photos.errorOrder };
  }
  const supabase = await createSessionClient();
  const { data, error } = await supabase.rpc("set_photo_order", {
    p_memorial_id: memorialId,
    p_photo_ids: photoIds,
    p_at_end: atEnd,
  });
  if (error || data !== true) {
    return { ok: false, error: wizard.story.photos.errorOrder };
  }
  await refreshIfPublished(memorialId);
  return { ok: true };
}

/** Vraća i naslovnu nakon brisanja: redoslijed u obrascu zna biti drukčiji od spremljenog, a zamjenu bira baza. */
export async function deletePhotoAction(
  memorialId: string,
  photoId: string,
): Promise<{ ok: true; coverId: string | null } | { ok: false; error: string }> {
  const supabase = await createSessionClient();
  const { data, error } = await supabase
    .from("memorial_photos")
    .delete()
    .eq("id", photoId)
    .eq("memorial_id", memorialId)
    .select("id, storage_path");
  if (error || !data || data.length === 0) {
    return { ok: false, error: common.errors.generic };
  }
  await removePhotoFiles(supabase, data[0].storage_path);
  // Ako je uklonjena naslovna, sljedeća fotografija preuzima njezino mjesto.
  const { data: memorial } = await supabase
    .from("memorials")
    .select("cover_photo_id")
    .eq("id", memorialId)
    .maybeSingle();
  let coverId = memorial?.cover_photo_id ?? null;
  if (memorial && coverId === null) {
    const { data: next } = await supabase
      .from("memorial_photos")
      .select("id")
      .eq("memorial_id", memorialId)
      .eq("kind", "photo")
      .order("sort_order")
      .order("created_at")
      .limit(1);
    if (next && next.length > 0) {
      await supabase.from("memorials").update({ cover_photo_id: next[0].id }).eq("id", memorialId);
      coverId = next[0].id;
    }
  }
  await refreshIfPublished(memorialId);
  return { ok: true, coverId };
}

export type PublishState = {
  error: string | null;
  /** Upisana adresa već ima račun: poslan je kod za prijavu. */
  existingEmail?: string;
};

/**
 * Objava besplatnog spomena. Anonimni vlasnik uz objavu upisuje e-mail koji potvrđuje poslije
 * (odluka vlasnika 14. 12. 2026.); baza provjerava vlasništvo, ime i da je adresa upisana.
 */
export async function publishFreeAction(id: string, _previous: PublishState, formData: FormData): Promise<PublishState> {
  const viewer = await getViewer();
  const attached = await attachPublishEmail(viewer, formData.get("email"), `/izradi/${id}/pregled`);
  if (!attached.ok) {
    return "existing" in attached ? { error: null, existingEmail: attached.existing } : { error: attached.error };
  }
  const supabase = await createSessionClient();
  await supabase.rpc("track_funnel", { p_name: "email_entered", p_memorial_id: id });
  const { data: slug, error } = await supabase.rpc("publish_memorial", { p_id: id });
  if (error || !slug) {
    const message = error?.message ?? "";
    if (message.includes("name_required")) {
      return { error: wizard.review.missingName };
    }
    if (message.includes("free_limit")) {
      return { error: wizard.review.freeLimit };
    }
    if (message.includes("hidden_by_admin")) {
      return { error: wizard.review.hidden };
    }
    return { error: common.errors.generic };
  }
  await supabase.rpc("track_funnel", { p_name: "published_free", p_memorial_id: id });
  updateTag(`memorial:${id}`);
  updateTag(`memorial-slug:${slug}`);
  updateTag("sitemap");
  updateTag("livada");
  // Javni spomen dobiva i cvijet na Livadi sjećanja, koja ima vlastitu oznaku predmemorije.
  updateTag(MEADOW_TAG);
  redirect(`/spomen/${slug}?objavljeno=1${attached.pending ? "&potvrda=1" : ""}`);
}
