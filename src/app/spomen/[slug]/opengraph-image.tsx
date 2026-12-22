import { CARD_SIZES } from "@/server/og/card";
import { getPublicCard } from "@/server/og/public-card";

export const size = CARD_SIZES.og;
export const contentType = "image/png";
export const alt = "Spomen-stranica ljubimca na Tragu šape";

/** Slika za dijeljenje poveznice, iz predmemorije poslužitelja. Postoji samo za javne, objavljene memorijale. */
export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const card = await getPublicCard(slug, "og");
  if (!card) {
    return new Response(null, { status: 404 });
  }
  return new Response(card.png, { headers: { "Content-Type": contentType, "Cache-Control": "no-cache", ETag: card.etag } });
}
