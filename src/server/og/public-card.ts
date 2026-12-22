import "server-only";
import { createHash } from "node:crypto";
import { ImageResponse } from "next/og";
import { cacheLife, cacheTag } from "next/cache";
import { getPublicMemorialBySlug, memorialTags } from "@/server/memorials/access";
import { CARD_SIZES, coverDataUrl, loadCardFonts, renderCard, type CardFormat } from "@/server/og/card";

export type PublicCard = { png: Uint8Array<ArrayBuffer>; etag: string };

/**
 * Nacrtana kartica javnog spomena iz predmemorije poslužitelja, ili null kad javnog spomena na toj adresi nema:
 * o tome odlučuje `getPublicMemorialBySlug`, pa se nejavni spomen ne crta i ne sprema. Slika nosi oznake spomena,
 * pa promjena vidljivosti, podataka ili fotografije briše i nju.
 *
 * Oznaka `livada` je ovdje zbog privatnosti, iz istog razloga kao ondje.
 */
export async function getPublicCard(slug: string, format: CardFormat): Promise<PublicCard | null> {
  "use cache";
  cacheTag(`memorial-slug:${slug}`, "livada");
  const view = await getPublicMemorialBySlug(slug);
  if (!view) {
    cacheLife("minutes");
    return null;
  }
  cacheTag(...memorialTags(view.memorial));
  const [fonts, photo] = await Promise.all([loadCardFonts(), coverDataUrl(view)]);
  if (photo || view.photos.length === 0) {
    cacheLife("hours");
  } else {
    // Fotografija postoji, a nije pročitana: kvar je prolazan, pa kartica bez nje ne smije ostati sat vremena.
    cacheLife("seconds");
  }
  const image = new ImageResponse(renderCard(view, photo, format), { ...CARD_SIZES[format], fonts });
  const png = new Uint8Array(await image.arrayBuffer());
  return { png, etag: `"${createHash("sha256").update(png).digest("hex").slice(0, 32)}"` };
}
