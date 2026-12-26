import "server-only";
import sharp from "sharp";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { PhotoVariant } from "@/lib/memorial";
import type { Database } from "@/server/supabase/database.types";

export const MEDIA_BUCKET = "memorial-media";
export const MAX_UPLOAD_BYTES = 12 * 1024 * 1024;

const VARIANTS: Array<{ name: PhotoVariant; size: number; quality: number }> = [
  { name: "full", size: 2000, quality: 82 },
  { name: "medium", size: 1200, quality: 80 },
  { name: "thumb", size: 480, quality: 76 },
];

export function variantPath(storagePath: string, variant: PhotoVariant): string {
  return `${storagePath}/${variant}.webp`;
}

export type ProcessedPhoto = {
  width: number;
  height: number;
  files: Array<{ variant: PhotoVariant; data: Buffer }>;
};

/** Početni bajtovi formata koje primamo: JPEG, PNG, GIF, TIFF, WebP te HEIF i AVIF. */
const PHOTO_SIGNATURE = /^(?:\xff\xd8\xff|\x89PNG|GIF8|II\*\0|MM\0\*|RIFF[^]{4}WEBP|\0[^]{3}ftyp)/;

/**
 * Čita sliku, ispravlja orijentaciju i radi tri inačice u WebP-u. Izlaz ne nosi metapodatke,
 * pa s fotografije nestaju EXIF i GPS lokacija. Baca grešku ako datoteka nije slika.
 *
 * `sharp` zna crtati i SVG, a SVG od jednog kilobajta može ga zauzeti dulje od minute, bez mogućnosti prekida.
 * Zato se datoteka koja ne počinje kao fotografija odbija prije čitanja. (`sharp.block` nije rješenje: Next istom
 * bibliotekom crta slike za dijeljenje, a one nastaju iz SVG-a.)
 */
export async function processPhoto(input: Buffer): Promise<ProcessedPhoto> {
  if (!PHOTO_SIGNATURE.test(input.toString("latin1", 0, 12))) {
    throw new Error("Datoteka nije fotografija.");
  }
  const files: ProcessedPhoto["files"] = [];
  let width = 0;
  let height = 0;
  for (const variant of VARIANTS) {
    const { data, info } = await sharp(input, { failOn: "error", limitInputPixels: 60_000_000 })
      .rotate()
      .resize({ width: variant.size, height: variant.size, fit: "inside", withoutEnlargement: true })
      .webp({ quality: variant.quality })
      .toBuffer({ resolveWithObject: true });
    files.push({ variant: variant.name, data });
    if (variant.name === "full") {
      width = info.width;
      height = info.height;
    }
  }
  return { width, height, files };
}

/** Briše sve tri inačice fotografije. Vraća je li uspjelo; datoteka koje nema nije greška. */
export async function removePhotoFiles(client: SupabaseClient<Database>, storagePath: string, bucket: string = MEDIA_BUCKET): Promise<boolean> {
  const { error } = await client.storage.from(bucket).remove(VARIANTS.map((variant) => variantPath(storagePath, variant.name)));
  return !error;
}
