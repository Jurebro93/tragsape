import "server-only";
import type { MeadowSpecies } from "@/lib/meadow";
import { PET_PHOTO_STATUSES, type PetPhotoStatus } from "@/lib/pet-photos";
import { variantPath } from "@/server/memorials/photos";
import { PET_PHOTO_BUCKET } from "@/server/pet-photos";
import { createSessionClient } from "@/server/supabase/session";
import { sanitizeFilename } from "./forms";
import { fetchAllRows, must, PAGE_SIZE, type SessionClient } from "./queries";

/**
 * Poslane fotografije za admin: „Na stranici” (galerija) i „Za društvene mreže”. I retci i slike čitaju se kroz RLS
 * (samo admin), bez servisnog ključa.
 */

/** Koliko dugo vrijedi adresa slike: dovoljno za pregled i preuzimanje, a kopirana poveznica brzo prestaje raditi. */
const IMAGE_URL_SECONDS = 60 * 60;

/** Ono što se o fotografiji vidi u oba dijela. */
export type PetPhotoCard = {
  id: string;
  createdAt: string;
  petName: string;
  species: MeadowSpecies;
  living: boolean;
  /** Povučenoj su rečenica i adresa obrisane; adresa ostaje samo ako je bila objavljena. */
  sentence: string | null;
  email: string | null;
  width: number;
  height: number;
  /** Privremene adrese slike: za pregled, veću sliku i preuzimanje; null kad slike više nema. */
  images: { medium: string; full: string; download: string } | null;
  /** Stranica za povlačenje: njome admin povuče fotografiju kad netko to zatraži na info@. */
  withdrawPath: string;
};

export type AdminPetPhoto = PetPhotoCard & {
  consentText: string;
  consentedAt: string;
  status: PetPhotoStatus;
  decidedAt: string | null;
  postUrl: string | null;
  postedAt: string | null;
  notifiedAt: string | null;
};

export function parsePetPhotoStatus(value: string | undefined): PetPhotoStatus {
  return (PET_PHOTO_STATUSES as readonly string[]).includes(value ?? "") ? (value as PetPhotoStatus) : "new";
}

/** Ista potpisana adresa, uz koju spremnik datoteku šalje kao preuzimanje pod zadanim imenom. */
function downloadUrl(signedUrl: string, petName: string, id: string): string {
  const url = new URL(signedUrl);
  url.searchParams.set("download", sanitizeFilename(`${petName.replaceAll(".", " ")} ${id.slice(0, 8)}`, "webp"));
  return url.href;
}

const CARD_COLUMNS =
  "id, created_at, pet_name, species, living, sentence, email, storage_path, width, height, status, withdraw_token" as const;

type CardRow = {
  id: string;
  created_at: string;
  pet_name: string;
  species: string;
  living: boolean;
  sentence: string | null;
  email: string | null;
  storage_path: string;
  width: number;
  height: number;
  status: string;
  withdraw_token: string;
};

/** Zajednički podaci s privremenim adresama slika, istim redom. Povučenoj su datoteke obrisane. */
async function toCards(supabase: SessionClient, rows: CardRow[]): Promise<PetPhotoCard[]> {
  const urls = new Map<string, string>();
  const paths = rows
    .filter((row) => row.status !== "withdrawn")
    .flatMap((row) => [variantPath(row.storage_path, "medium"), variantPath(row.storage_path, "full")]);
  if (paths.length > 0) {
    const signed = must(
      await supabase.storage.from(PET_PHOTO_BUCKET).createSignedUrls(paths, IMAGE_URL_SECONDS),
      "slike ljubimaca",
    );
    for (const item of signed) {
      if (item.path && item.signedUrl) urls.set(item.path, item.signedUrl);
    }
  }
  return rows.map((row) => {
    const medium = urls.get(variantPath(row.storage_path, "medium"));
    const full = urls.get(variantPath(row.storage_path, "full"));
    return {
      id: row.id,
      createdAt: row.created_at,
      petName: row.pet_name,
      species: row.species as MeadowSpecies,
      living: row.living,
      sentence: row.sentence,
      email: row.email,
      width: row.width,
      height: row.height,
      images: medium && full ? { medium, full, download: downloadUrl(full, row.pet_name, row.id) } : null,
      withdrawPath: `/pokazi-ljubimca/povuci?kljuc=${row.withdraw_token}`,
    };
  });
}

/** Fotografije za društvene mreže: samo one čiji je vlasnik to zasebno dopustio. */
export async function loadPetPhotos(status: PetPhotoStatus): Promise<AdminPetPhoto[]> {
  const supabase = await createSessionClient();
  const rows = must(
    await supabase
      .from("pet_photos")
      .select(`${CARD_COLUMNS}, consent_text, consented_at, decided_at, post_url, posted_at, notified_at`)
      .eq("status", status)
      .eq("social", true)
      .order("created_at", { ascending: status === "new" })
      .limit(100),
    "fotografije ljubimaca",
  );
  const cards = await toCards(supabase, rows);
  return rows.map((row, index) => ({
    ...cards[index],
    consentText: row.consent_text,
    consentedAt: row.consented_at,
    status: row.status as PetPhotoStatus,
    decidedAt: row.decided_at,
    postUrl: row.post_url,
    postedAt: row.posted_at,
    notifiedAt: row.notified_at,
  }));
}

// ---------------------------------------------------------------------------------------------
// Galerija na stranici
// ---------------------------------------------------------------------------------------------

export const GALLERY_FILTERS = ["all", "waiting", "hidden"] as const;
export type GalleryFilter = (typeof GALLERY_FILTERS)[number];

export function parseGalleryFilter(value: string | undefined): GalleryFilter {
  return (GALLERY_FILTERS as readonly string[]).includes(value ?? "") ? (value as GalleryFilter) : "all";
}

/** Otvorene prijave istog sadržaja, zbrojene po razlogu. */
export type OpenReports = { total: number; reasons: Array<{ reason: string; count: number }> };

export type AdminGalleryComment = {
  id: string;
  createdAt: string;
  author: string;
  text: string;
  hidden: boolean;
  /** Sakrio ga je vlasnik fotografije: admin ga ne vraća, samo briše. */
  ownerHidden: boolean;
  reports: OpenReports;
};

export type AdminGalleryPhoto = PetPhotoCard & {
  no: number;
  gallery: "none" | "visible" | "hidden";
  /** Je li se na stranici ikad vidjela; inače se nudi „Prikaži”, a ne „Vrati”. */
  shown: boolean;
  /** Sakrivena, a admin o njoj još nije odlučio (dnevna granica, prijave, ranije odbijena). */
  unreviewed: boolean;
  /** Dopuštenje za stranicu; null dok ga vlasnik fotografije ne da. */
  consent: { text: string; at: string } | null;
  invitedAt: string | null;
  social: boolean;
  /** Poslana prije galerije, a još bez odluke za društvene mreže. */
  waitsForSocial: boolean;
  reports: OpenReports;
  /** Prijavljeni su prvi, ostali od najnovijeg. */
  comments: AdminGalleryComment[];
};

/** Najviše prijavljenih fotografija u jednom upitu: toliko oznaka još stane u adresu upita. */
const REPORTED_LIMIT = 100;

function openReports(rows: Array<{ reason: string }>): OpenReports {
  const reasons = new Map<string, number>();
  for (const { reason } of rows) reasons.set(reason, (reasons.get(reason) ?? 0) + 1);
  return {
    total: rows.length,
    reasons: [...reasons].map(([reason, count]) => ({ reason, count })).sort((a, b) => b.count - a.count),
  };
}

/**
 * Fotografije u galeriji, najnovije prve, s prijavama i komentarima. `waiting` je točno ono što broji `petPhotos` u
 * `admin_attention`, pa broj u obavijesti i popis uvijek odgovaraju.
 */
export async function loadGalleryPhotos(
  filter: GalleryFilter,
  page: number,
): Promise<{ photos: AdminGalleryPhoto[]; total: number }> {
  const supabase = await createSessionClient();
  let query = supabase
    .from("pet_photos")
    .select(
      `${CARD_COLUMNS}, gallery_no, gallery_status, gallery_at, gallery_consent_text, gallery_consented_at, gallery_invited_at, gallery_reviewed_at, social`,
      { count: "exact" },
    )
    .neq("status", "withdrawn");
  if (filter === "hidden") {
    query = query.eq("gallery_status", "hidden");
  } else if (filter === "waiting") {
    const open = await fetchAllRows(
      (from, to) => supabase.from("pet_photo_reports").select("photo_id").is("closed_at", null).order("created_at").order("id").range(from, to),
      "prijave u galeriji",
    );
    const reported = [...new Set(open.map((row) => row.photo_id))].slice(0, REPORTED_LIMIT);
    query = query.or(
      [
        "and(status.eq.new,gallery_consent_text.is.null)",
        "and(gallery_status.eq.hidden,gallery_reviewed_at.is.null)",
        ...(reported.length > 0 ? [`id.in.(${reported.join(",")})`] : []),
      ].join(","),
    );
  }
  const from = (page - 1) * PAGE_SIZE;
  const result = await query
    .order("created_at", { ascending: false })
    .order("id")
    .range(from, from + PAGE_SIZE - 1);
  // Stranica iza zadnje (npr. nakon odluke o zadnjoj fotografiji na njoj) nije greška, nego prazan popis.
  if (result.error?.code === "PGRST103") {
    return { photos: [], total: 0 };
  }
  const rows = must(result, "galerija ljubimaca");
  if (rows.length === 0) {
    return { photos: [], total: result.count ?? 0 };
  }
  const ids = rows.map((row) => row.id);
  const [cards, comments, reports] = await Promise.all([
    toCards(supabase, rows),
    fetchAllRows(
      (first, last) =>
        supabase
          .from("pet_photo_comments")
          .select("id, photo_id, created_at, author, body, status, owner_hidden_at")
          .in("photo_id", ids)
          .order("created_at", { ascending: false })
          .order("id")
          .range(first, last),
      "komentari u galeriji",
    ),
    fetchAllRows(
      (first, last) =>
        supabase
          .from("pet_photo_reports")
          .select("photo_id, comment_id, reason")
          .in("photo_id", ids)
          .is("closed_at", null)
          .order("created_at")
          .order("id")
          .range(first, last),
      "prijave u galeriji",
    ),
  ]);
  const photos = rows.map((row, index): AdminGalleryPhoto => ({
    ...cards[index],
    no: row.gallery_no,
    gallery: row.gallery_status as AdminGalleryPhoto["gallery"],
    shown: row.gallery_at !== null,
    unreviewed: row.gallery_status === "hidden" && row.gallery_reviewed_at === null,
    consent:
      row.gallery_consent_text && row.gallery_consented_at
        ? { text: row.gallery_consent_text, at: row.gallery_consented_at }
        : null,
    invitedAt: row.gallery_invited_at,
    social: row.social,
    waitsForSocial: row.status === "new" && row.gallery_consent_text === null,
    reports: openReports(reports.filter((report) => report.photo_id === row.id && report.comment_id === null)),
    comments: comments
      .filter((comment) => comment.photo_id === row.id)
      .map((comment) => ({
        id: comment.id,
        createdAt: comment.created_at,
        author: comment.author,
        text: comment.body,
        hidden: comment.status === "hidden",
        ownerHidden: comment.owner_hidden_at !== null,
        reports: openReports(reports.filter((report) => report.comment_id === comment.id)),
      }))
      .sort((a, b) => Number(b.reports.total > 0) - Number(a.reports.total > 0)),
  }));
  return { photos, total: result.count ?? photos.length };
}

export type GalleryVisibility = "visible" | "hidden";

function rpcResult(result: { data: boolean | null; error: { message: string } | null }): PetPhotoChange {
  if (result.error) {
    console.error("[fotografije] odluka o galeriji nije spremljena", result.error.message);
    return "failed";
  }
  return result.data === true ? "ok" : "changed";
}

/** Prikaži („u redu je”, „vrati”) ili sakrij fotografiju. Bez dopuštenja vlasnika baza ne mijenja ništa. */
export async function setPetPhotoVisibility(
  supabase: SessionClient,
  id: string,
  status: GalleryVisibility,
): Promise<PetPhotoChange> {
  return rpcResult(await supabase.rpc("admin_set_pet_gallery", { p_id: id, p_status: status }));
}

/** Komentar je u redu: zatvara mu prijave i vraća ga ako su ga sakrile. Onaj koji je sakrio vlasnik fotografije ostaje sakriven. */
export async function approvePetComment(supabase: SessionClient, id: string): Promise<PetPhotoChange> {
  return rpcResult(await supabase.rpc("admin_set_pet_comment", { p_id: id, p_status: "visible" }));
}

export async function deletePetComment(supabase: SessionClient, id: string): Promise<PetPhotoChange> {
  return changeResult(await supabase.from("pet_photo_comments").delete().eq("id", id).select("id"));
}

// ---------------------------------------------------------------------------------------------
// Društvene mreže
// ---------------------------------------------------------------------------------------------

/** Odluke jednim klikom, po stanju u kojem je fotografija. Objava ide zasebno, uz adresu; povučena nema povratka. */
export const PET_PHOTO_DECISIONS = {
  new: ["approved", "rejected"],
  approved: ["rejected", "new"],
  rejected: ["new"],
  posted: ["approved"],
  withdrawn: [],
} as const satisfies Record<PetPhotoStatus, readonly PetPhotoStatus[]>;

/** `changed`: fotografija više nije u stanju koje admin vidi (druga kartica, povlačenje, brisanje po roku). */
export type PetPhotoChange = "ok" | "changed" | "failed";

function changeResult(result: { data: unknown[] | null; error: { message: string } | null }): PetPhotoChange {
  if (result.error) {
    console.error("[fotografije] odluka nije spremljena", result.error.message);
    return "failed";
  }
  return result.data?.length ? "ok" : "changed";
}

/** Odobri, odbij ili vrati. Vrijedi samo za fotografiju koja je još u stanju `from`. */
export async function decidePetPhoto(
  supabase: SessionClient,
  id: string,
  from: PetPhotoStatus,
  to: PetPhotoStatus,
): Promise<PetPhotoChange> {
  if (!(PET_PHOTO_DECISIONS[from] as readonly PetPhotoStatus[]).includes(to)) {
    return "failed";
  }
  return changeResult(
    await supabase
      .from("pet_photos")
      .update({ status: to, decided_at: to === "new" ? null : new Date().toISOString(), post_url: null, posted_at: null })
      .eq("id", id)
      .eq("status", from)
      .eq("social", true)
      .select("id"),
  );
}

/** Odobrena fotografija je objavljena na adresi `postUrl` (već provjerenoj kroz `checkPostUrl`). */
export async function markPetPhotoPosted(supabase: SessionClient, id: string, postUrl: string): Promise<PetPhotoChange> {
  return changeResult(
    await supabase
      .from("pet_photos")
      .update({ status: "posted", post_url: postUrl, posted_at: new Date().toISOString() })
      .eq("id", id)
      .eq("status", "approved")
      .eq("social", true)
      .select("id"),
  );
}
