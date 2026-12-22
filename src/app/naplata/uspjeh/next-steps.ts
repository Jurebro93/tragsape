import type { Visibility } from "@/lib/memorial";

export type NextStepKey = "story" | "photos" | "reminders" | "share" | "invite";

/** Jedan sljedeći korak nakon kupnje Memorijala. Bez adrese je korak samo rečenica. */
export type NextStep = { key: NextStepKey; href: string | null };

/**
 * Što kupac Memorijala može sljedeće napraviti na svom spomenu. Poveznice vode samo na stranice
 * koje taj kupac smije otvoriti: vlasnik s još nepotvrđenom adresom uređuje kroz izradu, a
 * podsjetnici i pozivnice su u računu, kamo dolazi tek nakon potvrde adrese. U adresama nema
 * ni imena ljubimca ni ključa za dijeljenje, jer se ova stranica mjeri.
 */
export function memorialNextSteps(
  memorial: { id: string; slug: string; visibility: Visibility },
  isAnonymous: boolean,
): NextStep[] {
  const edit = `/izradi/${memorial.id}/prica`;
  const account = `/moji-ljubimci/${memorial.id}`;
  return [
    // Priča i fotografije uređuju se na istoj stranici izrade.
    { key: "story", href: edit },
    { key: "photos", href: edit },
    { key: "reminders", href: isAnonymous ? null : `${account}/podsjetnici` },
    memorial.visibility === "private"
      ? // Privatni spomen se ne dijeli poveznicom: obitelj se poziva iz računa.
        { key: "invite", href: isAnonymous ? null : `${account}/suradnici` }
      : { key: "share", href: `/spomen/${memorial.slug}` },
  ];
}
