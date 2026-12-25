import "server-only";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import sharp from "sharp";
import { LOGO_PATH, PAW_PATH } from "@/components/icons";
import { formatLifespan } from "@/lib/format";
import { PETAL_COLORS, SCENE_COLORS, SPECIES_COLORS, type MeadowPetal, type MeadowSpecies } from "@/lib/meadow";
import type { MemorialView } from "@/lib/memorial";
import { speciesLabel } from "@/lib/species";
import { env } from "@/server/env";
import { MEDIA_BUCKET, variantPath } from "@/server/memorials/photos";
import { createAdminClient } from "@/server/supabase/admin";

/**
 * Slike za dijeljenje (OG, objava, story). Crtaju se samo za javne, objavljene memorijale;
 * pozivatelj je taj koji prije poziva provjerava da je memorijal javan.
 */

export type CardFormat = "og" | "objava" | "story";

export const CARD_SIZES: Record<CardFormat, { width: number; height: number }> = {
  og: { width: 1200, height: 630 },
  objava: { width: 1080, height: 1350 },
  story: { width: 1080, height: 1920 },
};

const DISPLAY = '"Bricolage", "Bricolage Ext"';
const SANS = '"DM Sans", "DM Sans Ext"';

const colors = {
  vanilla: "#FFFAF0",
  butter: "#FFE7A8",
  sun: "#F8B93B",
  terracotta: "#C2451F",
  plum: "#33242B",
  plumSoft: "#6B5560",
  teal: "#1F6F6B",
  mint: "#D5ECE8",
};

type FontEntry = { name: string; data: Buffer; weight: 500 | 700 | 800; style: "normal" };

let fontsPromise: Promise<FontEntry[]> | null = null;

/** Fontovi brenda s podskupom latin-ext, da č, ć, ž, š i đ izgledaju kao ostala slova. */
export function loadCardFonts(): Promise<FontEntry[]> {
  fontsPromise ??= (async () => {
    const base = join(process.cwd(), "node_modules", "@fontsource");
    const file = (pkg: string, name: string) => readFile(join(base, pkg, "files", name));
    const [displayLatin, displayExt, sansLatin, sansExt, sansBoldLatin, sansBoldExt] = await Promise.all([
      file("bricolage-grotesque", "bricolage-grotesque-latin-800-normal.woff"),
      file("bricolage-grotesque", "bricolage-grotesque-latin-ext-800-normal.woff"),
      file("dm-sans", "dm-sans-latin-500-normal.woff"),
      file("dm-sans", "dm-sans-latin-ext-500-normal.woff"),
      file("dm-sans", "dm-sans-latin-700-normal.woff"),
      file("dm-sans", "dm-sans-latin-ext-700-normal.woff"),
    ]);
    // Podskup latin-ext ima vlastito ime obitelji: tako se č, ć, ž, š i đ traže u istom pismu
    // i debljini, a ne u prvom fontu koji slučajno ima taj znak.
    return [
      { name: "Bricolage", data: displayLatin, weight: 800, style: "normal" },
      { name: "Bricolage Ext", data: displayExt, weight: 800, style: "normal" },
      { name: "DM Sans", data: sansLatin, weight: 500, style: "normal" },
      { name: "DM Sans Ext", data: sansExt, weight: 500, style: "normal" },
      { name: "DM Sans", data: sansBoldLatin, weight: 700, style: "normal" },
      { name: "DM Sans Ext", data: sansBoldExt, weight: 700, style: "normal" },
    ];
  })();
  return fontsPromise;
}

/** Naslovna fotografija kao kvadratni JPEG u data URL-u, ili null ako je nema. */
export async function coverDataUrl(view: MemorialView): Promise<string | null> {
  const cover = view.photos.find((photo) => photo.id === view.memorial.coverPhotoId) ?? view.photos[0];
  if (!cover) {
    return null;
  }
  const { data } = await createAdminClient()
    .storage.from(MEDIA_BUCKET)
    .download(variantPath(`${view.memorial.id}/${cover.id}`, "medium"));
  if (!data) {
    return null;
  }
  try {
    const jpeg = await sharp(Buffer.from(await data.arrayBuffer()))
      .resize({ width: 720, height: 720, fit: "cover" })
      .jpeg({ quality: 84 })
      .toBuffer();
    return `data:image/jpeg;base64,${jpeg.toString("base64")}`;
  } catch {
    return null;
  }
}

function Paw({ size, color }: { size: number; color: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64">
      <path d={PAW_PATH} fill={color} />
    </svg>
  );
}

function Mark({ size, color }: { size: number; color: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64">
      <path d={LOGO_PATH} fill={color} />
    </svg>
  );
}

function Portrait({ photo, size }: { photo: string | null; size: number }) {
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        width: size,
        height: size,
        borderRadius: size,
        border: `${Math.round(size * 0.035)}px solid ${colors.sun}`,
        background: colors.mint,
        overflow: "hidden",
      }}
    >
      {photo ? (
        // eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text -- crtež za ImageResponse
        <img src={photo} width={size} height={size} style={{ objectFit: "cover" }} />
      ) : (
        <Paw size={Math.round(size * 0.4)} color={colors.teal} />
      )}
    </div>
  );
}

/** JSX kartice za zadani format. Dugo ime se smanjuje da stane u jedan ili dva reda. */
export function renderCard(view: MemorialView, photo: string | null, format: CardFormat) {
  const { memorial } = view;
  const { width, height } = CARD_SIZES[format];
  const name = memorial.name || "Spomen";
  const kind = memorial.breed ?? speciesLabel(memorial.species);
  const lifespan = formatLifespan(
    { date: memorial.birthDate, precision: memorial.birthPrecision },
    { date: memorial.deathDate, precision: memorial.deathPrecision },
  );
  const landscape = format === "og";
  const baseNameSize = format === "og" ? 124 : format === "objava" ? 140 : 168;
  const nameSize = baseNameSize * (name.length > 14 ? 0.62 : name.length > 9 ? 0.8 : 1);
  const dedication =
    !landscape && memorial.dedication
      ? memorial.dedication.length > 150
        ? `${memorial.dedication.slice(0, 147).trimEnd()}…`
        : memorial.dedication
      : null;

  const brand = (
    <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
      <Mark size={landscape ? 40 : 52} color={colors.terracotta} />
      <span style={{ fontFamily: DISPLAY, fontSize: landscape ? 34 : 44, fontWeight: 800, color: colors.plum }}>
        Trag šape
      </span>
    </div>
  );

  const details = (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        alignItems: landscape ? "flex-start" : "center",
        textAlign: landscape ? "left" : "center",
        gap: landscape ? 18 : 26,
      }}
    >
      <div
        style={{
          display: "flex",
          fontFamily: DISPLAY,
          fontSize: nameSize,
          fontWeight: 800,
          lineHeight: 0.95,
          letterSpacing: -3,
          color: colors.plum,
        }}
      >
        {name}
      </div>
      {kind ? (
        <div
          style={{
            display: "flex",
            padding: landscape ? "8px 22px" : "12px 30px",
            borderRadius: 999,
            background: colors.teal,
            color: "#FFFFFF",
            fontSize: landscape ? 28 : 38,
            fontWeight: 700,
          }}
        >
          {kind}
        </div>
      ) : null}
      {lifespan ? (
        <div style={{ display: "flex", fontSize: landscape ? 30 : 40, fontWeight: 500, color: colors.plum }}>
          {lifespan}
        </div>
      ) : null}
    </div>
  );

  if (landscape) {
    return (
      <div
        style={{
          display: "flex",
          width,
          height,
          background: colors.butter,
          fontFamily: SANS,
          padding: 64,
          alignItems: "center",
          gap: 64,
        }}
      >
        <Portrait photo={photo} size={420} />
        <div style={{ display: "flex", flexDirection: "column", flex: 1, height: "100%", justifyContent: "space-between" }}>
          {brand}
          {details}
          <div style={{ display: "flex", fontSize: 26, color: colors.plumSoft }}>Spomen-stranica ljubimca</div>
        </div>
      </div>
    );
  }

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        width,
        height,
        background: colors.vanilla,
        fontFamily: SANS,
      }}
    >
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          gap: format === "story" ? 64 : 30,
          background: colors.butter,
          borderBottomLeftRadius: 96,
          borderBottomRightRadius: 96,
          padding: format === "story" ? "150px 80px 110px" : "52px 80px 56px",
        }}
      >
        {brand}
        <Portrait photo={photo} size={format === "story" ? 600 : 400} />
        {details}
      </div>
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          flex: 1,
          alignItems: "center",
          justifyContent: "center",
          padding: format === "story" ? "40px 96px" : "28px 80px",
          gap: format === "story" ? 40 : 24,
        }}
      >
        {dedication ? (
          <div
            style={{
              display: "flex",
              textAlign: "center",
              fontFamily: DISPLAY,
              fontSize: format === "story" ? 54 : 40,
              fontWeight: 800,
              lineHeight: 1.2,
              color: colors.plum,
            }}
          >
            „{dedication}”
          </div>
        ) : null}
        <div style={{ display: "flex", fontSize: format === "story" ? 34 : 30, color: colors.plumSoft }}>
          {new URL(env.siteUrl).host}
        </div>
      </div>
    </div>
  );
}

const TRAIL: ReadonlyArray<{ left: number; top: number; turn: number; size: number }> = [
  { left: 700, top: 505, turn: 58, size: 58 },
  { left: 800, top: 455, turn: 44, size: 62 },
  { left: 880, top: 372, turn: 60, size: 66 },
  { left: 985, top: 322, turn: 42, size: 70 },
  { left: 1058, top: 232, turn: 56, size: 74 },
];

/**
 * Slika za dijeljenje stranica koje nemaju vlastitu: naslovnica, cjenik, Livada, članci, alati.
 * Dug naslov (npr. naslov članka) se smanjuje da stane u tri reda.
 */
export function renderSiteCard({ title, subtitle, label }: { title: string; subtitle?: string; label?: string }) {
  const { width, height } = CARD_SIZES.og;
  const titleSize = title.length > 70 ? 56 : title.length > 44 ? 68 : title.length > 24 ? 84 : 112;
  let host = "";
  try {
    host = new URL(env.siteUrl).host;
  } catch {
    host = "";
  }
  return (
    <div
      style={{
        display: "flex",
        position: "relative",
        width,
        height,
        background: colors.butter,
        fontFamily: SANS,
        overflow: "hidden",
      }}
    >
      <div
        style={{
          display: "flex",
          position: "absolute",
          right: -150,
          top: -170,
          width: 560,
          height: 560,
          borderRadius: 560,
          background: colors.sun,
        }}
      />
      {TRAIL.map((step) => (
        <div
          key={step.left}
          style={{
            display: "flex",
            position: "absolute",
            left: step.left,
            top: step.top,
            transform: `rotate(${step.turn}deg)`,
          }}
        >
          <Paw size={step.size} color="#FFFFFF" />
        </div>
      ))}
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          width: "100%",
          height: "100%",
          padding: 72,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
          <Mark size={48} color={colors.terracotta} />
          <span style={{ fontFamily: DISPLAY, fontSize: 40, fontWeight: 800, color: colors.plum }}>Trag šape</span>
        </div>
        <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 22, maxWidth: 780 }}>
          {label ? (
            <div
              style={{
                display: "flex",
                padding: "8px 22px",
                borderRadius: 999,
                background: colors.teal,
                color: "#FFFFFF",
                fontSize: 26,
                fontWeight: 700,
              }}
            >
              {label}
            </div>
          ) : null}
          <div
            style={{
              display: "flex",
              fontFamily: DISPLAY,
              fontSize: titleSize,
              fontWeight: 800,
              lineHeight: 1.02,
              letterSpacing: -2,
              color: colors.plum,
            }}
          >
            {title}
          </div>
          {subtitle ? (
            <div style={{ display: "flex", fontSize: 34, fontWeight: 500, color: colors.plum }}>{subtitle}</div>
          ) : null}
        </div>
        <div style={{ display: "flex", fontSize: 26, color: colors.plumSoft }}>{host}</div>
      </div>
    </div>
  );
}

/**
 * Naslovna slika članka (tipografski predložak koji je vlasnik odabrao 27. 11. 2026.):
 * znak brenda gore, a dolje tema, kratka crta i naslov. Bez fotografije, u paleti stranice.
 */
export function renderArticleCard({ title, topic }: { title: string; topic: string }) {
  const { width, height } = CARD_SIZES.og;
  const titleSize = title.length > 90 ? 54 : title.length > 64 ? 62 : title.length > 40 ? 72 : 86;
  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        width,
        height,
        background: colors.vanilla,
        fontFamily: SANS,
        padding: "64px 72px 72px",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
        <Mark size={44} color={colors.terracotta} />
        <span style={{ fontFamily: DISPLAY, fontSize: 38, fontWeight: 800, color: colors.plum }}>Trag šape</span>
      </div>
      <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-start" }}>
        <div
          style={{
            display: "flex",
            fontSize: 26,
            fontWeight: 700,
            letterSpacing: 3,
            textTransform: "uppercase",
            color: colors.terracotta,
          }}
        >
          {topic}
        </div>
        <div
          style={{ display: "flex", width: 132, height: 8, borderRadius: 8, background: colors.sun, margin: "22px 0 30px" }}
        />
        <div
          style={{
            display: "flex",
            fontFamily: DISPLAY,
            fontSize: titleSize,
            fontWeight: 800,
            lineHeight: 1.06,
            letterSpacing: -1.5,
            color: colors.plum,
            maxWidth: 1040,
          }}
        >
          {title}
        </div>
      </div>
    </div>
  );
}

/**
 * Slika za dijeljenje cvijeta s Livade sjećanja: cvijet u boji koju je vlasnik odabrao, ime i broj cvijeta.
 * Boje cvijeta dolaze od pozivatelja (iste su kao na platnu). Bez e-maila, posvete i ičega osim javnih podataka cvijeta.
 */
export function renderFlowerCard({
  title,
  label,
  place,
  petalColor,
  centerColor,
  stemColor,
  outline,
  turn,
}: {
  title: string;
  label: string;
  place: string;
  petalColor: string;
  centerColor: string;
  stemColor: string;
  /** Obrub latica, za bijeli cvijet na svijetloj podlozi. */
  outline?: string;
  /** Zakret latica u radijanima, da cvijet izgleda kao na livadi. */
  turn: number;
}) {
  const { width, height } = CARD_SIZES.og;
  const titleSize = title.length > 64 ? 54 : title.length > 44 ? 64 : 78;
  const r = 96;
  const headX = 210;
  const headY = 190;
  return (
    <div style={{ display: "flex", position: "relative", width, height, background: colors.butter, fontFamily: SANS, overflow: "hidden" }}>
      <div
        style={{ display: "flex", position: "absolute", left: -120, bottom: -330, width: 660, height: 520, borderRadius: 660, background: colors.mint }}
      />
      <div style={{ display: "flex", position: "absolute", left: 60, top: 60 }}>
        <svg width="420" height="540" viewBox="0 0 420 540">
          <path
            d={`M210 520 Q250 360 ${headX} ${headY}`}
            fill="none"
            stroke={stemColor}
            strokeWidth="18"
            strokeLinecap="round"
          />
          {[0, 1, 2, 3, 4].map((k) => {
            const a = turn + (k / 5) * Math.PI * 2;
            return (
              <circle
                key={k}
                cx={headX + Math.cos(a) * r * 0.78}
                cy={headY + Math.sin(a) * r * 0.78}
                r={r * 0.62}
                fill={petalColor}
                stroke={outline ?? petalColor}
                strokeWidth="3"
              />
            );
          })}
          <circle cx={headX} cy={headY} r={r * 0.48} fill={centerColor} />
        </svg>
      </div>
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          position: "absolute",
          left: 500,
          top: 0,
          width: 640,
          height: "100%",
          padding: "64px 0 72px",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
          <Mark size={44} color={colors.terracotta} />
          <span style={{ fontFamily: DISPLAY, fontSize: 38, fontWeight: 800, color: colors.plum }}>Trag šape</span>
        </div>
        <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 22 }}>
          <div
            style={{ display: "flex", padding: "8px 22px", borderRadius: 999, background: colors.teal, color: "#FFFFFF", fontSize: 26, fontWeight: 700 }}
          >
            {label}
          </div>
          <div
            style={{ display: "flex", fontFamily: DISPLAY, fontSize: titleSize, fontWeight: 800, lineHeight: 1.06, letterSpacing: -1.5, color: colors.plum }}
          >
            {title}
          </div>
          <div style={{ display: "flex", fontSize: 28, fontWeight: 500, color: colors.plum }}>{place}</div>
        </div>
      </div>
    </div>
  );
}

/** Cvjetovi na slici Livade: stalan raspored, veći su bliže. Izmišljeni su i nemaju imena. */
const MEADOW_FLOWERS: ReadonlyArray<{ x: number; y: number; size: number; petal: MeadowPetal; species: MeadowSpecies; turn: number }> = [
  { x: 668, y: 330, size: 96, petal: "sunce", species: "pas", turn: 0.4 },
  { x: 838, y: 288, size: 104, petal: "terakota", species: "macka", turn: 1.1 },
  { x: 1018, y: 322, size: 100, petal: "bijela", species: "pas", turn: 0.2 },
  { x: 742, y: 440, size: 132, petal: "sljiva", species: "kunic", turn: 0.9 },
  { x: 930, y: 420, size: 140, petal: "teal", species: "pas", turn: 0.5 },
  { x: 1104, y: 446, size: 134, petal: "koralj", species: "macka", turn: 1.4 },
];

/**
 * Slika za dijeljenje same Livade: naziv mjesta, jedna rečenica što je cvijet i da je besplatan, i livada s cvjetovima
 * u bojama koje se mogu odabrati.
 */
export function renderMeadowCard({ title, subtitle }: { title: string; subtitle: string }) {
  const { width, height } = CARD_SIZES.og;
  return (
    <div style={{ display: "flex", position: "relative", width, height, background: colors.butter, fontFamily: SANS, overflow: "hidden" }}>
      <div style={{ display: "flex", position: "absolute", right: 60, top: 54, width: 150, height: 150, borderRadius: 150, background: colors.sun }} />
      <div style={{ display: "flex", position: "absolute", left: 590, top: 330, width: 1100, height: 760, borderRadius: 760, background: "#DDE8D0" }} />
      <div style={{ display: "flex", position: "absolute", left: 0, top: 0 }}>
        <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`}>
          {MEADOW_FLOWERS.map((flower) => {
            const r = flower.size * 0.32;
            const foot = flower.y + flower.size;
            return (
              <g key={`${flower.x}-${flower.y}`}>
                <path
                  d={`M${flower.x} ${foot} Q${flower.x + r * 0.35} ${foot - flower.size * 0.5} ${flower.x} ${flower.y}`}
                  fill="none"
                  stroke={SCENE_COLORS.stem}
                  strokeWidth={flower.size * 0.07}
                  strokeLinecap="round"
                />
                {[0, 1, 2, 3, 4].map((k) => {
                  const a = flower.turn + (k / 5) * Math.PI * 2;
                  return (
                    <circle
                      key={k}
                      cx={flower.x + Math.cos(a) * r * 0.78}
                      cy={flower.y + Math.sin(a) * r * 0.78}
                      r={r * 0.62}
                      fill={PETAL_COLORS[flower.petal]}
                      stroke={flower.petal === "bijela" ? SCENE_COLORS.outline : PETAL_COLORS[flower.petal]}
                      strokeWidth="2"
                    />
                  );
                })}
                <circle cx={flower.x} cy={flower.y} r={r * 0.48} fill={SPECIES_COLORS[flower.species]} />
              </g>
            );
          })}
        </svg>
      </div>
      <div
        style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", width: 640, height: "100%", padding: "64px 0 72px 72px" }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
          <Mark size={48} color={colors.terracotta} />
          <span style={{ fontFamily: DISPLAY, fontSize: 40, fontWeight: 800, color: colors.plum }}>Trag šape</span>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
          <div style={{ display: "flex", fontFamily: DISPLAY, fontSize: 92, fontWeight: 800, lineHeight: 0.98, letterSpacing: -3, color: colors.plum }}>{title}</div>
          <div style={{ display: "flex", fontSize: 36, fontWeight: 500, lineHeight: 1.3, color: colors.plum }}>{subtitle}</div>
        </div>
      </div>
    </div>
  );
}
