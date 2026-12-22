import type { ArticleSummary, Cluster } from "@/lib/content/types";

/**
 * Stranice „Zdravstveni problemi kod pasa” i „… kod mačaka”: svi članci o zdravlju jedne životinje
 * na jednom mjestu, složeni po područjima. Ista podjela vrijedi i na stranici teme „Zdravlje” te za
 * „Iz iste teme” na dnu članka (`related.ts`). Članak ulazi po oznaci životinje (polje `animals`), a u
 * područje po popisu `GROUP_BY_SLUG`; za članak kojeg na popisu nema odlučuju riječi iz adrese.
 * Test (`tests/hubs.test.ts`) nad datotekama iz `content/clanci` čuva da hitni članci ne padnu u „Ostalo”.
 */

export const HUBS = ["zdravlje-pasa", "zdravlje-macaka"] as const;
export type Hub = (typeof HUBS)[number];

export const HUB_ANIMAL: Record<Hub, "pas" | "macka"> = { "zdravlje-pasa": "pas", "zdravlje-macaka": "macka" };

/** Teme Vodiča koje ulaze na stranicu zdravlja: zdravlje, te starost i kraj života. */
const HUB_CLUSTERS: readonly Cluster[] = ["zdravlje", "kraj-zivota"];

export const HUB_GROUPS = ["hitno", "paraziti", "prevencija", "koza", "otrovi", "starost", "ostalo"] as const;
export type HubGroup = (typeof HUB_GROUPS)[number];

/** Članci kojima riječi iz adrese ne pogađaju područje (naslov ga ne spominje ili spominje krivo). */
const GROUP_BY_SLUG: Readonly<Record<string, HubGroup>> = {
  "macak-ne-moze-mokriti-hitno-stanje": "hitno",
  "macja-kuga-panleukopenija": "hitno",
  "parvoviroza-kod-psa": "hitno",
  "stenecak-kod-psa": "hitno",
  "pas-je-progutao-strano-tijelo": "hitno",
  "toplinski-udar-kod-psa": "hitno",
  "epilepsija-kod-psa-sto-uciniti-tijekom-napadaja": "hitno",
  "piometra-kod-kuje": "hitno",
  "prva-pomoc-za-psa-sto-imati-kod-kuce": "hitno",
  "rana-kod-psa-prva-pomoc": "hitno",
  "ubod-pcele-ili-ose-kod-psa": "hitno",
  "ugriz-drugog-psa-sto-uciniti": "hitno",
  "ugriz-zmije-kod-psa-u-hrvatskoj": "hitno",
  "trovanje-kod-psa-i-macke-znakovi-i-prva": "otrovi",
  "pas-je-pojeo-cokoladu-sto-uciniti": "otrovi",
  "lajmska-bolest-kod-psa": "paraziti",
  "suga-kod-psa-vrste-i-lijecenje": "paraziti",
  "toksoplazmoza-macka-i-trudnoca": "paraziti",
  "usni-grinje-kod-macke-i-psa": "paraziti",
  "kastracija-psa-prednosti-i-rizici": "prevencija",
  "alergije-kod-macke": "koza",
  "alergije-kod-psa-hrana-okolis-buhe": "koza",
  "gingivitis-i-stomatitis-kod-macke": "koza",
  "gljivice-na-kozi-psa-i-macke-mikrosporija": "koza",
  "hematom-uske-kod-psa": "koza",
  "hot-spot-vlazni-dermatitis-kod-psa": "koza",
  "kako-cistiti-usi-psu": "koza",
  "linjanje-psa-sto-je-normalno": "koza",
  "los-zadah-kod-psa-uzroci": "koza",
  "otpadanje-dlake-kod-macke-uzroci": "koza",
  "otpadanje-dlake-kod-psa-uzroci": "koza",
  "pas-lize-sape-moguci-uzroci": "koza",
  "perut-kod-psa-i-macke": "koza",
  "vadenje-zuba-kod-psa-i-macke-sto-ocekivati": "koza",
  "zdrava-dlaka-psa-prehrana-i-njega": "koza",
  "demencija-kod-starog-psa": "starost",
  "vestibularni-sindrom-kod-starog-psa": "starost",
  "iznenadna-smrt-macke-moguci-uzroci-i-sto-uciniti": "starost",
};

/** Riječi iz adrese za članke izvan popisa; vrijedi prvi pogodak. */
const GROUP_MATCH: Record<Exclude<HubGroup, "ostalo">, RegExp> = {
  hitno: /povraca|proljev|zatvor|gastritis|pankreatitis|torzija|ne-jede|hitna|hitno-stanje/,
  paraziti: /krpelj|buhe|glist|parazit|lismanioz|babezioz|srcani-crv|zastita-od/,
  prevencija: /cijeplj|cipiranje|putovnica|steriliz|pregled(?!ati)|cjenik/,
  koza: /koze|uha|zubi|zubnog-kamenc/,
  otrovi: /otrovn|trovanj|cokolad/,
  starost: /stari|stara|umire|uspavlj|odluciti|posljednji|koliko-zive|godine|suplement/,
};

export function hubPath(hub: Hub): string {
  return `/vodic/${hub}`;
}

export function isHub(value: string): value is Hub {
  return (HUBS as readonly string[]).includes(value);
}

/** Područje članka: s popisa, inače po riječima iz adrese. */
export function hubGroupOf(slug: string): HubGroup {
  return (
    GROUP_BY_SLUG[slug] ??
    (Object.keys(GROUP_MATCH) as Array<Exclude<HubGroup, "ostalo">>).find((key) => GROUP_MATCH[key].test(slug)) ??
    "ostalo"
  );
}

/** Područje članka za povezivanje; teme izvan stranica zdravlja nemaju područja. */
export function articleArea(article: { slug: string; cluster: Cluster }): HubGroup | null {
  return HUB_CLUSTERS.includes(article.cluster) ? hubGroupOf(article.slug) : null;
}

export type AreaGroup = { group: HubGroup; articles: ArticleSummary[] };

/** Zadani članci po područjima, istim redom kojim su zadani; područja bez članaka se izostavljaju. */
export function areaGroups(articles: readonly ArticleSummary[]): AreaGroup[] {
  return HUB_GROUPS.map((group) => ({
    group,
    articles: articles.filter((article) => hubGroupOf(article.slug) === group),
  })).filter((entry) => entry.articles.length > 0);
}

/** Članci stranice zdravlja jedne životinje, po područjima. */
export function hubGroups(hub: Hub, articles: ArticleSummary[]): AreaGroup[] {
  const animal = HUB_ANIMAL[hub];
  return areaGroups(articles.filter((article) => HUB_CLUSTERS.includes(article.cluster) && article.animals.includes(animal)));
}

/** Stranice zdravlja na koje članak pripada (za poveznicu na dnu zdravstvenih članaka). */
export function hubsForArticle(article: { cluster: Cluster; animals: string[] }): Hub[] {
  if (!HUB_CLUSTERS.includes(article.cluster)) return [];
  return HUBS.filter((hub) => article.animals.includes(HUB_ANIMAL[hub]));
}
