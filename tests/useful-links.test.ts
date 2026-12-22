import { describe, expect, it } from "vitest";
import { isInternalPath } from "@/lib/content/attribution";
import { CLUSTERS } from "@/lib/content/types";
import { isLivingPetTopic, MEMORIAL_LINKS, NO_MEMORIAL_SLUGS, USEFUL_LINK_PATHS, USEFUL_LINKS, usefulLinkHref, usefulLinks } from "@/lib/content/useful";
import { content } from "@/messages/hr/content";
import { adminClient, anonClient } from "./helpers/supabase";

/**
 * Blok „Korisno uz ovaj članak" i sekcija prema Velikoj livadi: članak o zdravlju živog ljubimca
 * nikad ne nudi sućut, posvetu, Livadu ni spomen; članci o gubitku nude Livadu i spomen.
 */

describe("korisne poveznice prema temi članka", () => {
  it("zdravlje i prehrana nude veterinare i alate za dob, nikad sućut ni spomen", () => {
    for (const cluster of ["zdravlje", "prehrana"] as const) {
      for (const animals of [[], ["pas"], ["macka"], ["pas", "macka"]]) {
        const links = usefulLinks({ cluster, animals });
        expect(links[0]).toBe("vets");
        expect(links.filter((link) => MEMORIAL_LINKS.includes(link))).toEqual([]);
      }
    }
  });

  it("alat za dob prati životinju iz članka", () => {
    expect(usefulLinks({ cluster: "zdravlje", animals: ["pas"] })).toEqual(["vets", "dog-years"]);
    expect(usefulLinks({ cluster: "zdravlje", animals: ["macka"] })).toEqual(["vets", "cat-years"]);
    expect(usefulLinks({ cluster: "prehrana", animals: [] })).toEqual(["vets", "dog-years", "cat-years"]);
    expect(usefulLinks({ cluster: "zdravlje", animals: ["pas", "macka"] })).toEqual(["vets", "dog-years", "cat-years"]);
  });

  it("članak samo o drugim životinjama ne nudi pseće ni mačje godine", () => {
    expect(usefulLinks({ cluster: "zdravlje", animals: ["kunic"] })).toEqual(["vets"]);
    expect(usefulLinks({ cluster: "zdravlje", animals: ["kunic", "ptica", "ostalo"] })).toEqual(["vets"]);
    expect(usefulLinks({ cluster: "prehrana", animals: ["kunic", "pas"] })).toEqual(["vets", "dog-years"]);
  });

  it("nestali ljubimac i tuđa nađena životinja dobivaju samo praktične poveznice", () => {
    expect(NO_MEMORIAL_SLUGS).toContain("kad-ljubimac-nestane-i-ne-vrati-se-kako");
    expect(NO_MEMORIAL_SLUGS).toContain("nasao-si-mrtvu-zivotinju-na-cesti-koga-zvati");
    for (const slug of NO_MEMORIAL_SLUGS) {
      for (const cluster of ["tugovanje", "nakon-smrti", "prigodni-datumi", "kraj-zivota"] as const) {
        const links = usefulLinks({ cluster, animals: [], slug });
        expect(links).toEqual(["vets"]);
        expect(links.filter((link) => MEMORIAL_LINKS.includes(link))).toEqual([]);
      }
    }
    // Drugi članak iste teme i dalje počinje Livadom.
    expect(usefulLinks({ cluster: "tugovanje", animals: [], slug: "koliko-traje-tuga-za-ljubimcem" })[0]).toBe("meadow");
  });

  it("tugovanje, prigodni datumi i nakon smrti počinju Livadom i spomenom", () => {
    for (const cluster of ["tugovanje", "prigodni-datumi", "nakon-smrti"] as const) {
      expect(usefulLinks({ cluster, animals: [] }).slice(0, 2)).toEqual(["meadow", "memorial"]);
    }
  });

  it("kraj života prvo nudi veterinare i oproštaj, a Livadu i spomen tek zatim, bez sućuti", () => {
    const links = usefulLinks({ cluster: "kraj-zivota", animals: ["pas"] });
    expect(links).toEqual(["vets", "farewell", "meadow", "memorial"]);
    expect(links).not.toContain("condolence");
  });

  it("svaka tema ima poveznice, bez ponavljanja, najviše četiri", () => {
    for (const cluster of CLUSTERS) {
      const links = usefulLinks({ cluster, animals: [] });
      expect(links.length).toBeGreaterThan(0);
      expect(links.length).toBeLessThanOrEqual(4);
      expect(new Set(links).size).toBe(links.length);
      expect(isLivingPetTopic(cluster)).toBe(cluster === "zdravlje" || cluster === "prehrana");
    }
  });

  it("svaka poveznica ima tekst i putanju unutar stranice, bez upita u adresi", () => {
    for (const key of USEFUL_LINKS) {
      expect(content.article.more.items[key].label).not.toBe("");
      expect(content.article.more.items[key].body).not.toBe("");
      expect(isInternalPath(USEFUL_LINK_PATHS[key])).toBe(true);
      expect(USEFUL_LINK_PATHS[key]).not.toContain("?");
    }
  });
});

describe("izvor posjeta u bloku „Korisno”", () => {
  it("poveznica na izradu nosi oznaku članka, ostale vode na svoju stranicu", () => {
    expect(usefulLinkHref("memorial", "znakovi-da-pas-umire")).toBe("/izradi?iz=znakovi-da-pas-umire&cta=korisno");
    for (const key of USEFUL_LINKS.filter((item) => item !== "memorial")) {
      expect(usefulLinkHref(key, "znakovi-da-pas-umire")).toBe(USEFUL_LINK_PATHS[key]);
    }
  });
});

describe("sekcija prema Velikoj livadi u bazi", () => {
  it("postoji, aktivna je i vodi na /livada bez ikakvog upita", async () => {
    const { data, error } = await anonClient()
      .from("cta_blocks")
      .select("key, target, active, heading, button_label")
      .eq("key", "trag-na-livadi")
      .maybeSingle();
    expect(error).toBeNull();
    expect(data?.active).toBe(true);
    expect(data?.target).toBe("/livada");
  });

  it("migracija je nije dodijelila člancima o zdravlju, prehrani ni kraju života", async () => {
    const { data, error } = await adminClient()
      .from("article_cta")
      .select("slot, article:articles!inner(cluster)")
      .eq("cta_key", "trag-na-livadi");
    expect(error).toBeNull();
    const clusters = new Set((data ?? []).map((row) => (row.article as unknown as { cluster: string }).cluster));
    for (const cluster of ["zdravlje", "prehrana", "kraj-zivota"]) {
      expect(clusters.has(cluster)).toBe(false);
    }
    expect((data ?? []).every((row) => row.slot === "middle")).toBe(true);
  });

  it("iznimke po članku nemaju sekciju prema Livadi", async () => {
    const { data, error } = await adminClient()
      .from("article_cta")
      .select("slot, article:articles!inner(slug)")
      .eq("cta_key", "trag-na-livadi")
      .in("article.slug", [...NO_MEMORIAL_SLUGS]);
    expect(error).toBeNull();
    expect(data ?? []).toEqual([]);
  });
});
