import { ImageResponse } from "next/og";
import { livada } from "@/messages/hr/livada";
import { CARD_SIZES, loadCardFonts, renderMeadowCard } from "@/server/og/card";

export const size = CARD_SIZES.og;
export const contentType = "image/png";
export const alt = livada.shareImage.alt;

/** Slika uz podijeljenu poveznicu na Livadu: kaže što je cvijet i da je besplatan. Bez stvarnih imena. */
export default async function Image() {
  const fonts = await loadCardFonts();
  return new ImageResponse(renderMeadowCard({ title: livada.shareImage.title, subtitle: livada.shareImage.subtitle }), { ...size, fonts });
}
