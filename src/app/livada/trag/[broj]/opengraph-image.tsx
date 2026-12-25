import { ImageResponse } from "next/og";
import { PETAL_COLORS, SCENE_COLORS, SPECIES_COLORS } from "@/lib/meadow";
import { placeText } from "@/lib/meadow-text";
import { fill } from "@/lib/text";
import { common } from "@/messages/hr/common";
import { meadow } from "@/messages/hr/meadow";
import { getPublicTrail } from "@/server/meadow";
import { CARD_SIZES, loadCardFonts, renderFlowerCard } from "@/server/og/card";

export const size = CARD_SIZES.og;
export const contentType = "image/png";
export const alt = meadow.trail.imageAlt;

/** Slika za dijeljenje traga: cvijet u odabranoj boji, ime, broj i mjesto na livadi. Bez e-maila i posvete. */
export default async function Image({ params }: { params: Promise<{ broj: string }> }) {
  const { broj } = await params;
  const trail = /^\d{1,12}$/.test(broj) ? await getPublicTrail(Number(broj)) : null;
  if (!trail) {
    return new Response(null, { status: 404 });
  }
  const fonts = await loadCardFonts();
  return new ImageResponse(
    renderFlowerCard({
      title: fill(meadow.trail.title, { name: trail.name }),
      label: fill(meadow.trail.eyebrow, { number: trail.number.toLocaleString("hr-HR") }),
      place: placeText(trail.species, trail.zoneIndex),
      petalColor: PETAL_COLORS[trail.petal],
      centerColor: SPECIES_COLORS[trail.species],
      stemColor: SCENE_COLORS.stem,
      outline: trail.petal === "bijela" ? SCENE_COLORS.outline : undefined,
      turn: (trail.number * 0.7) % (Math.PI * 2),
    }),
    { ...size, fonts },
  );
}
