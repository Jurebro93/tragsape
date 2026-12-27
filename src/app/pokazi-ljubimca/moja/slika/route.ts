import { variantPath } from "@/server/memorials/photos";
import { PET_PHOTO_BUCKET } from "@/server/pet-gallery";
import { createAdminClient } from "@/server/supabase/admin";

const TOKEN = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

/**
 * Fotografija za stranicu `/pokazi-ljubimca/moja`: vlasnik je vidi i dok nije u galeriji. Pristup daje samo ključ iz
 * e-maila; tek kad on odgovara nepovučenoj fotografiji, datoteka se dohvaća servisnim ključem.
 */
export async function GET(request: Request) {
  const token = new URL(request.url).searchParams.get("kljuc") ?? "";
  const missing = () => new Response(null, { status: 404, headers: { "Cache-Control": "private, no-store" } });
  if (!TOKEN.test(token)) {
    return missing();
  }
  const admin = createAdminClient();
  const { data: photo } = await admin
    .from("pet_photos")
    .select("storage_path")
    .eq("withdraw_token", token)
    .neq("status", "withdrawn")
    .maybeSingle();
  if (!photo) {
    return missing();
  }
  const { data: file } = await admin.storage.from(PET_PHOTO_BUCKET).download(variantPath(photo.storage_path, "medium"));
  if (!file) {
    return missing();
  }
  return new Response(file, {
    headers: { "Content-Type": "image/webp", "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" },
  });
}
