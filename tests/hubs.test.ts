import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { HUBS, hubGroupOf, hubGroups, hubsForArticle } from "@/lib/content/hubs";
import { content } from "@/messages/hr/content";
import type { ArticleSummary, Cluster } from "@/lib/content/types";

const article = (slug: string, cluster: Cluster, animals: string[]): ArticleSummary => ({
  id: slug,
  slug,
  cluster,
  title: slug,
  excerpt: null,
  publishedAt: null,
  animals,
});

describe("stranice zdravlja po životinjama", () => {
  const all = [
    article("pas-povraca-uzroci-i-kada-veterinaru", "zdravlje", ["pas"]),
    article("macka-ne-jede-zasto-je-to-hitno", "zdravlje", ["macka"]),
    article("otrovne-biljke-za-pse-i-macke", "zdravlje", ["pas", "macka"]),
    article("krpelj-na-psu-sto-uciniti-i-kada-veterinaru", "zdravlje", ["pas"]),
    article("stari-pas-znakovi-da-pati", "kraj-zivota", ["pas"]),
    article("posveta-za-psa-primjeri", "tugovanje", ["pas"]),
  ];

  it("uzima samo članke te životinje iz zdravlja i kraja života, po područjima", () => {
    const groups = hubGroups("zdravlje-pasa", all);
    expect(groups.map((g) => g.group)).toEqual(["hitno", "paraziti", "otrovi", "starost"]);
    expect(groups.flatMap((g) => g.articles.map((a) => a.slug))).not.toContain("posveta-za-psa-primjeri");
    expect(groups.flatMap((g) => g.articles.map((a) => a.slug))).not.toContain("macka-ne-jede-zasto-je-to-hitno");
  });

  it("članak za obje životinje vodi na obje stranice, članak o tugovanju ni na jednu", () => {
    expect(hubsForArticle(all[2])).toEqual(["zdravlje-pasa", "zdravlje-macaka"]);
    expect(hubsForArticle(all[5])).toEqual([]);
  });
});

describe("područja nad stvarnim člancima iz content/clanci", () => {
  const folder = new URL("../content/clanci/", import.meta.url);
  const field = (text: string, name: string) => new RegExp(`^${name}:\\s*"?([^"\\n]*)"?\\s*$`, "m").exec(text)?.[1]?.trim() ?? "";
  const files = readdirSync(folder)
    .filter((name) => name.endsWith(".md"))
    .map((name) => {
      const head = readFileSync(new URL(name, folder), "utf8").split("\n---")[0];
      const animals = field(head, "animals").split(",").map((item) => item.trim()).filter(Boolean);
      return article(field(head, "slug"), field(head, "cluster") as Cluster, animals);
    });
  const slugs = new Set(files.map((item) => item.slug));

  it("hitna stanja i otrovanja nisu u „Ostalo”", () => {
    const expected = {
      hitno: [
        "macak-ne-moze-mokriti-hitno-stanje",
        "pas-je-progutao-strano-tijelo",
        "toplinski-udar-kod-psa",
        "epilepsija-kod-psa-sto-uciniti-tijekom-napadaja",
        "ugriz-zmije-kod-psa-u-hrvatskoj",
        "piometra-kod-kuje",
        "nadutost-i-torzija-zeluca-kod-psa",
      ],
      otrovi: ["trovanje-kod-psa-i-macke-znakovi-i-prva", "pas-je-pojeo-cokoladu-sto-uciniti", "otrovne-namirnice-za-pse-i-macke"],
    } as const;
    for (const [group, list] of Object.entries(expected)) {
      for (const slug of list) {
        expect(slugs.has(slug), slug).toBe(true);
        expect(hubGroupOf(slug), slug).toBe(group);
      }
    }
  });

  it("mokraćni kamenci nisu među zubima, a tumori nisu među cijepljenjem", () => {
    expect(hubGroupOf("mokracni-kamenci-kod-psa-i-macke")).toBe("ostalo");
    expect(hubGroupOf("tumori-kod-pasa-kvrzice-koje-treba-pregledati")).toBe("ostalo");
    expect(hubGroupOf("ciscenje-zubnog-kamenca-kod-psa-cijena")).toBe("koza");
    expect(hubGroupOf("veterinarski-pregled-rendgen-i-ultrazvuk-cijene")).toBe("prevencija");
  });

  it("„Ostalo” je manji dio stranice", () => {
    for (const hub of HUBS) {
      const groups = hubGroups(hub, files);
      const total = groups.reduce((sum, group) => sum + group.articles.length, 0);
      const other = groups.find((group) => group.group === "ostalo")?.articles.length ?? 0;
      expect(other / total, hub).toBeLessThan(0.4);
    }
  });

  it("svaka stavka iz „Kada ne čekati” vodi na postojeći članak o toj životinji", () => {
    for (const hub of HUBS) {
      const own = new Set(hubGroups(hub, files).flatMap((group) => group.articles.map((item) => item.slug)));
      for (const item of content.guide.hubs.pages[hub].urgent) {
        expect(own.has(item.slug), `${hub}: ${item.slug}`).toBe(true);
      }
    }
    const urinary = content.guide.hubs.pages["zdravlje-macaka"].urgent.find((item) => item.text.includes("mokraće"));
    expect(urinary?.slug).toBe("macak-ne-moze-mokriti-hitno-stanje");
  });
});
