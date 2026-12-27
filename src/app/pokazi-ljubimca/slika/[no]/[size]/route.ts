import { parseGalleryNo, type GalleryImageSize } from "@/lib/pet-gallery";
import { variantPath } from "@/server/memorials/photos";
import { PET_PHOTO_BUCKET, visiblePhotoFolder } from "@/server/pet-gallery";
import { createAdminClient } from "@/server/supabase/admin";

const SIZES: readonly GalleryImageSize[] = ["full", "medium", "thumb"];

/**
 * Slika iz galerije, samo dok je fotografija vidljiva. Spremnik je privatan, pa je dohvaća servisni ključ tek nakon što
 * baza potvrdi vidljivost. U predmemoriji preglednika je najviše 5 minuta, da povučena brzo nestane; nakon toga oznaka
 * `ETag` štedi ponovno preuzimanje one koja je i dalje vidljiva.
 */
export async function GET(request: Request, context: RouteContext<"/pokazi-ljubimca/slika/[no]/[size]">) {
  const params = await context.params;
  const no = parseGalleryNo(params.no);
  const size = SIZES.find((name) => name === params.size);
  const folder = no !== null && size ? await visiblePhotoFolder(no) : null;
  if (!size || !folder) {
    return new Response(null, { status: 404, headers: { "Cache-Control": "no-store" } });
  }
  const headers = {
    "Cache-Control": "public, max-age=300, must-revalidate",
    ETag: `"${no}-${size}"`,
    // Stranica fotografije je noindex; isto vrijedi za sliku, inače bi ostala u tražilici i nakon povlačenja.
    "X-Robots-Tag": "noindex",
  };
  if (request.headers.get("if-none-match") === headers.ETag) {
    return new Response(null, { status: 304, headers });
  }
  const { data: file, error } = await createAdminClient().storage.from(PET_PHOTO_BUCKET).download(variantPath(folder, size));
  if (error || !file) {
    return new Response(null, { status: 404, headers: { "Cache-Control": "no-store" } });
  }
  return new Response(file, { headers: { ...headers, "Content-Type": "image/webp" } });
}
