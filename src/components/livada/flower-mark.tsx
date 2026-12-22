import { PETAL_COLORS, SCENE_COLORS, SPECIES_COLORS, type MeadowPetal, type MeadowSpecies } from "@/lib/meadow";

/**
 * Cvijet kakav je na livadi: pet latica u odabranoj boji, sredina u boji vrste, kratka stabljika.
 * Cvijet koji ima spomen-stranicu ima i dva lista na stabljici; to je jedina razlika u obliku.
 */
export function FlowerMark({
  petal,
  species,
  number,
  size = 120,
  label,
  memorial = false,
}: {
  petal: MeadowPetal;
  species: MeadowSpecies;
  /** Broj traga okreće latice kao na platnu, pa cvijet izgleda isto na oba mjesta. */
  number: number;
  size?: number;
  label?: string;
  /** Cvijet ima javnu spomen-stranicu: crta se s listovima. */
  memorial?: boolean;
}) {
  const r = 24;
  const headX = 50;
  const headY = 42;
  const turn = (number * 0.7) % (Math.PI * 2);
  return (
    <svg
      width={size}
      height={size * 1.2}
      viewBox="0 0 100 120"
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      className="shrink-0"
    >
      <path d={`M50 114 Q58 80 ${headX} ${headY}`} fill="none" stroke={SCENE_COLORS.stem} strokeWidth="5" strokeLinecap="round" />
      {memorial
        ? [-1, 1].map((side) => (
            <ellipse
              key={side}
              cx={54 + side * 13}
              cy={84}
              rx={13}
              ry={5.5}
              transform={`rotate(${side * -32} ${54 + side * 13} 84)`}
              fill={SCENE_COLORS.leaf}
            />
          ))
        : null}
      {[0, 1, 2, 3, 4].map((k) => {
        const a = turn + (k / 5) * Math.PI * 2;
        return (
          <circle
            key={k}
            cx={headX + Math.cos(a) * r * 0.78}
            cy={headY + Math.sin(a) * r * 0.78}
            r={r * 0.62}
            fill={PETAL_COLORS[petal]}
            stroke={petal === "bijela" ? SCENE_COLORS.outline : undefined}
            strokeWidth={petal === "bijela" ? 1 : undefined}
          />
        );
      })}
      <circle cx={headX} cy={headY} r={r * 0.48} fill={SPECIES_COLORS[species]} />
    </svg>
  );
}
