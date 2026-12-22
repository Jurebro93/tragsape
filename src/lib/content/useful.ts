import { buildCtaHref } from "@/lib/content/attribution";
import type { Cluster } from "@/lib/content/types";

/**
 * Blok „Korisno uz ovaj članak": koje se poveznice nude ovisi o temi članka. Čista logika, bez
 * sučelja i baze, da se pravilo može provjeriti testom.
 *
 * - Zdravlje i prehrana čita vlasnik živog ljubimca: nude se veterinari iz imenika i alati za dob,
 *   nikad riječi sućuti, posveta, Livada ni spomen.
 * - Kraj života: veterinari i pomoć oko oproštaja, a tek zatim, tiho, Livada i spomen.
 * - Nakon smrti, tugovanje i prigodni datumi: Livada i spomen prvi, uz praktične poveznice.
 * - Iznimke po članku (`NO_MEMORIAL_SLUGS`): tema je o gubitku, ali ljubimac nije umro ili nije
 *   čitateljev, pa ostaju samo praktične poveznice.
 */

export const USEFUL_LINKS = [
  "vets",
  "crematoria",
  "dog-years",
  "cat-years",
  "farewell",
  "meadow",
  "memorial",
  "dedication",
  "condolence",
] as const;
export type UsefulLink = (typeof USEFUL_LINKS)[number];

/** Odredišta su stalne putanje unutar stranice; tekstovi su u porukama. */
export const USEFUL_LINK_PATHS: Record<UsefulLink, string> = {
  vets: "/imenik/veterinari",
  crematoria: "/imenik/krematoriji",
  "dog-years": "/alati/psece-godine",
  "cat-years": "/alati/macje-godine",
  farewell: "/alati/oprostaj",
  meadow: "/livada",
  memorial: "/izradi",
  dedication: "/alati/posveta",
  condolence: "/alati/sucut",
};

/** Odredište s oznakom članka: izrada spomena tako zna koji je članak doveo vlasnika. */
export function usefulLinkHref(key: UsefulLink, articleSlug: string): string {
  const path = USEFUL_LINK_PATHS[key];
  return key === "memorial" ? buildCtaHref(path, articleSlug, "korisno") : path;
}

/** Poveznice koje pretpostavljaju da je ljubimac umro; ne smiju stajati uz članke o živom ljubimcu. */
export const MEMORIAL_LINKS: readonly UsefulLink[] = ["meadow", "memorial", "dedication", "condolence", "crematoria"];

/** Teme koje čita vlasnik živog ljubimca. */
const LIVING_PET_CLUSTERS: readonly Cluster[] = ["zdravlje", "prehrana"];

export function isLivingPetTopic(cluster: Cluster): boolean {
  return LIVING_PET_CLUSTERS.includes(cluster);
}

/**
 * Članci iz tema o gubitku u kojima ljubimac nije umro ili nije čitateljev: vlasnik koji još traži
 * nestalog ljubimca i prolaznik koji je našao tuđu životinju. Ne dobivaju Livadu, spomen, posvetu ni
 * sućut, ni u bloku „Korisno" ni kao sekciju usred teksta (isti popis je u migraciji
 * `20261221105900_clanci_trag_na_livadi_iznimke.sql`).
 */
export const NO_MEMORIAL_SLUGS: readonly string[] = [
  "kad-ljubimac-nestane-i-ne-vrati-se-kako",
  "nasao-si-mrtvu-zivotinju-na-cesti-koga-zvati",
];

/**
 * Alati za dob prema životinji iz članka. Prazan popis znači članak za sve ljubimce i dobiva oba;
 * članak samo o drugim životinjama (kunić, ptica…) ne dobiva nijedan.
 */
function ageTools(animals: readonly string[]): UsefulLink[] {
  const dog = animals.includes("pas");
  const cat = animals.includes("macka");
  if (animals.length === 0 || (dog && cat)) {
    return ["dog-years", "cat-years"];
  }
  if (dog) {
    return ["dog-years"];
  }
  return cat ? ["cat-years"] : [];
}

export function usefulLinks(article: { cluster: Cluster; animals: readonly string[]; slug?: string }): UsefulLink[] {
  if (article.slug && NO_MEMORIAL_SLUGS.includes(article.slug) && !isLivingPetTopic(article.cluster)) {
    return ["vets"];
  }
  switch (article.cluster) {
    case "zdravlje":
    case "prehrana":
      return ["vets", ...ageTools(article.animals)];
    case "kraj-zivota":
      return ["vets", "farewell", "meadow", "memorial"];
    case "nakon-smrti":
      return ["meadow", "memorial", "crematoria", "dedication"];
    case "tugovanje":
    case "prigodni-datumi":
      return ["meadow", "memorial", "dedication", "condolence"];
  }
}
