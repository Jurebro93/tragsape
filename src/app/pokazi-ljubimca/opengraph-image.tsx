import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import sharp from "sharp";
import { LOGO_PATH } from "@/components/icons";
import { common } from "@/messages/hr/common";
import { petPhotos } from "@/messages/hr/pet-photos";
import { env } from "@/server/env";
import { CARD_SIZES, loadCardFonts } from "@/server/og/card";

const t = petPhotos.page;

export const size = CARD_SIZES.og;
export const contentType = "image/png";
export const alt = t.shareImage.alt;

const PHOTO_WIDTH = 540;

/** Jacky na desnoj strani slike. JPEG, jer crtač slika za dijeljenje ne čita WebP. */
async function photoUrl(): Promise<string> {
  const jpeg = await sharp(await readFile(join(process.cwd(), "public/primjeri/pravi/jacky.webp")))
    .resize({ width: PHOTO_WIDTH, height: size.height, fit: "cover", position: "right" })
    .jpeg({ quality: 86 })
    .toBuffer();
  return `data:image/jpeg;base64,${jpeg.toString("base64")}`;
}

/** Slika uz podijeljenu poveznicu: poziv da se pošalje fotografija. */
export default async function Image() {
  const [fonts, photo] = await Promise.all([loadCardFonts(), photoUrl()]);
  const display = { fontFamily: '"Bricolage", "Bricolage Ext"', fontWeight: 800, color: "#33242B" };
  return new ImageResponse(
    (
      <div style={{ display: "flex", width: "100%", height: "100%", background: "#FFE7A8", fontFamily: '"DM Sans", "DM Sans Ext"', color: "#33242B" }}>
        <div style={{ display: "flex", flex: 1, flexDirection: "column", justifyContent: "space-between", padding: "60px 40px 60px 64px" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
            <svg width={48} height={48} viewBox="0 0 64 64">
              <path d={LOGO_PATH} fill="#C2451F" />
            </svg>
            <span style={{ ...display, fontSize: 40 }}>{common.brand}</span>
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
            <div style={{ ...display, display: "flex", fontSize: 88, lineHeight: 1.02, letterSpacing: -2 }}>{t.title}</div>
            <div style={{ display: "flex", fontSize: 32, fontWeight: 500, lineHeight: 1.3 }}>{t.shareImage.subtitle}</div>
          </div>
          <div style={{ display: "flex", fontSize: 28, fontWeight: 700 }}>{`${new URL(env.siteUrl).host}/pokazi-ljubimca`}</div>
        </div>
        {/* eslint-disable-next-line jsx-a11y/alt-text -- crtež za ImageResponse */}
        <img src={photo} width={PHOTO_WIDTH} height={size.height} style={{ borderTopLeftRadius: 72, borderBottomLeftRadius: 72 }} />
      </div>
    ),
    { ...size, fonts },
  );
}
