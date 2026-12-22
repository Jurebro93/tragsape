import { describe, expect, it } from "vitest";
import { areaGroups } from "@/lib/content/hubs";
import { searchTitles } from "@/lib/content/title-search";
import { readArticleFiles } from "./helpers/article-files";

/** Stranica teme Zdravlje: područja i pretraga po naslovu, nad stvarnim člancima. */

const health = readArticleFiles().filter((article) => article.cluster === "zdravlje");
const found = (query: string) => searchTitles(health, query)?.map((article) => article.slug) ?? null;

describe("tema Zdravlje po područjima", () => {
  it("svaki članak je u točno jednom području, a područja nisu prazna", () => {
    const groups = areaGroups(health);
    expect(groups.length).toBeGreaterThan(5);
    expect(groups.every((group) => group.articles.length > 0)).toBe(true);
    const all = groups.flatMap((group) => group.articles.map((article) => article.slug));
    expect(all.sort()).toEqual(health.map((article) => article.slug).sort());
  });
});

describe("pretraga po naslovu", () => {
  it("ne ovisi o kvačicama, velikim slovima ni redoslijedu riječi", () => {
    expect(found("macka povraca")).toContain("macka-povraca-uzroci-i-kada-veterinaru");
    for (const query of ["mačka povraća", "POVRAĆA mačka", "  povraca   macka "]) {
      expect(found(query), query).toEqual(found("macka povraca"));
    }
    expect(found("štenećak")).toEqual(found("stenecak"));
    expect(found("stenecak")).toContain("stenecak-kod-psa");
  });

  it("nalazi drugi padež i vrstu ljubimca koju naslov piše drukčije", () => {
    expect(found("mačka proljev")).toEqual(["proljev-kod-macke-sto-uciniti"]);
    expect(found("pas proljev")).toEqual(["proljev-kod-psa-sto-uciniti"]);
  });

  it("nalazi česte riječi u obliku koji naslov nema", () => {
    for (const query of ["povraćanje", "povraćanje kod psa"]) expect(found(query), query).toContain("pas-povraca-uzroci-i-kada-veterinaru");
    for (const query of ["uho", "uši"]) expect(found(query), query).toContain("upala-uha-kod-macke");
    expect(found("oči")).toContain("upala-oka-kod-psa-konjunktivitis");
    expect(found("bubrezi")).toContain("zatajenje-bubrega-kod-psa");
    expect(found("krpeljima")).toContain("krpelj-na-psu-sto-uciniti-i-kada-veterinaru");
    expect(found("psima")).toEqual(found("psa"));
    expect(found("mačkama")).toEqual(found("mačka"));
  });

  it("riječ traži od početka riječi u naslovu", () => {
    const articles = [
      { slug: "a", title: "Bezopasna kvržica", animals: ["macka"] },
      { slug: "b", title: "Pas šepa", animals: ["pas"] },
    ];
    expect(searchTitles(articles, "pas")?.map((article) => article.slug)).toEqual(["b"]);
  });

  it("bez upita ne filtrira, a nepoznata riječ ne nalazi ništa", () => {
    for (const query of ["", " ", "k", "?!", "kod"]) expect(found(query), query).toBeNull();
    expect(found("xylofon")).toEqual([]);
  });
});
