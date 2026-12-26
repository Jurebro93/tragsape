import "server-only";
import type { MeadowSpecies } from "@/lib/meadow";
import { PET_PHOTO_STATUSES, type PetPhotoStatus } from "@/lib/pet-photos";
import { variantPath } from "@/server/memorials/photos";
import { PET_PHOTO_BUCKET } from "@/server/pet-photos";
import { createSessionClient } from "@/server/supabase/session";
import { sanitizeFilename } from "./forms";
import { must, type SessionClient } from "./queries";

/** Poslane fotografije za admin. I retci i slike čitaju se kroz RLS (samo admin), bez servisnog ključa. */

/** Koliko dugo vrijedi adresa slike: dovoljno za pregled i preuzimanje, a kopirana poveznica brzo prestaje raditi. */
const IMAGE_URL_SECONDS = 60 * 60;

export type AdminPetPhoto = {
  id: string;
  createdAt: string;
  petName: string;
  species: MeadowSpecies;
  living: boolean;
  /** Povučenoj su rečenica i adresa obrisane; adresa ostaje samo ako je bila objavljena. */
  sentence: string | null;
  email: string | null;
  consentText: string;
  consentedAt: string;
  width: number;
  height: number;
  status: PetPhotoStatus;
  decidedAt: string | null;
  postUrl: string | null;
  postedAt: string | null;
  notifiedAt: string | null;
  /** Privremene adrese slike: za pregled, veću sliku i preuzimanje; null kad slike više nema. */
  images: { medium: string; full: string; download: string } | null;
  /** Stranica za povlačenje: njome admin povuče fotografiju kad netko to zatraži na info@. */
  withdrawPath: string;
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

export async function loadPetPhotos(status: PetPhotoStatus): Promise<AdminPetPhoto[]> {
  const supabase = await createSessionClient();
  const rows = must(
    await supabase
      .from("pet_photos")
      .select(
        "id, created_at, pet_name, species, living, sentence, email, consent_text, consented_at, storage_path, width, height, status, decided_at, post_url, posted_at, notified_at, withdraw_token",
      )
      .eq("status", status)
      .order("created_at", { ascending: status === "new" })
      .limit(100),
    "fotografije ljubimaca",
  );
  const urls = new Map<string, string>();
  if (status !== "withdrawn" && rows.length > 0) {
    const paths = rows.flatMap((row) => [variantPath(row.storage_path, "medium"), variantPath(row.storage_path, "full")]);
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
      consentText: row.consent_text,
      consentedAt: row.consented_at,
      width: row.width,
      height: row.height,
      status: row.status as PetPhotoStatus,
      decidedAt: row.decided_at,
      postUrl: row.post_url,
      postedAt: row.posted_at,
      notifiedAt: row.notified_at,
      images: medium && full ? { medium, full, download: downloadUrl(full, row.pet_name, row.id) } : null,
      withdrawPath: `/pokazi-ljubimca/povuci?kljuc=${row.withdraw_token}`,
    };
  });
}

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
      .select("id"),
  );
}
