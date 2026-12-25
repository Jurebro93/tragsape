import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Viewer } from "@/server/auth";
import type { Client } from "./helpers/supabase";

// Sesija u testu: tko šalje obrazac i kojim klijentom piše u bazu.
const session: { viewer: Viewer | null; client: Client | null } = { viewer: null, client: null };

vi.mock("next/cache", () => ({ updateTag: vi.fn(), revalidateTag: vi.fn(), cacheLife: vi.fn(), cacheTag: vi.fn() }));
vi.mock("next/navigation", () => ({
  redirect: vi.fn((url: string) => {
    throw new Error(`REDIRECT:${url}`);
  }),
}));
vi.mock("@/server/auth", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/server/auth")>()),
  getViewer: vi.fn(async () => session.viewer),
}));
vi.mock("@/server/supabase/session", () => ({ createSessionClient: async () => session.client }));

import { updateTag } from "next/cache";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import * as wizardActions from "@/app/izradi/actions";
import { memorialNextSteps } from "@/app/naplata/uspjeh/next-steps";
import { FREE_EXAMPLE_HASH, FREE_EXAMPLE_HREF } from "@/components/examples/free-example";
import { ExampleTiers } from "@/components/examples/tier-switch";
import { asFreeExample, exampleMemorial, examplePaidParts } from "@/lib/example-memorials";
import { EXAMPLE_PETS } from "@/lib/examples";
import { FREE_PHOTO_LIMIT, presentForTier } from "@/lib/memorial";
import { checkout } from "@/messages/hr/checkout";
import { common } from "@/messages/hr/common";
import { marketing } from "@/messages/hr/marketing";
import { memorial as memorialText } from "@/messages/hr/memorial";
import { wizard } from "@/messages/hr/wizard";
import { adminClient, cleanupUsers, createDraft, createUser, type TestUser } from "./helpers/supabase";

/**
 * Primjer s prekidačem paketa, koraci nakon plaćanja i objava besplatnog spomena: što primjer smije
 * pokazati, kamo vode poveznice nakon kupnje i koje se predmemorije osvježavaju pri objavi.
 */

describe("primjer: isti ljubimac kao besplatni spomen i kao Memorijal", () => {
  it("besplatna inačica pokazuje samo ono što besplatni spomen pokazuje", () => {
    for (const pet of EXAMPLE_PETS) {
      const paid = exampleMemorial(pet.key);
      const free = presentForTier(asFreeExample(paid));
      expect(free.memorial.tier).toBe("free");
      expect(free.memorial.name).toBe(paid.memorial.name);
      expect(free.memorial.dedication).toBe(paid.memorial.dedication);
      expect(free.guestbook).toEqual(paid.guestbook);
      expect(free.gestures).toEqual(paid.gestures);
      expect(free.letters).toEqual([]);
      expect(free.timeline).toEqual([]);
      expect(free.memorial.storyMd).toBeNull();
      expect(free.memorial.traits).toEqual([]);
      expect(free.photos.length).toBeLessThanOrEqual(FREE_PHOTO_LIMIT);
      // Memorijal na primjeru ostaje netaknut: izvorni primjer se ne mijenja.
      expect(paid.memorial.tier).toBe("memorial");
    }
  });

  it("svaki primjer ima vlastito pismo, a pismo piše obitelj ljubimcu", () => {
    const bodies = new Set<string>();
    for (const pet of EXAMPLE_PETS) {
      const view = exampleMemorial(pet.key);
      expect(view.letters.length).toBeGreaterThan(0);
      expect(examplePaidParts(view)).toContain("letters");
      for (const letter of view.letters) {
        bodies.add(letter.body);
        // Obraćanje ljubimcu u drugom licu; nijedna rečenica nije napisana u ime ljubimca.
        expect(letter.body).toMatch(/\b(ti|tebe|tvoj[aeiu]?|tvom|si)\b/i);
        expect(letter.body).not.toMatch(/\b(moj[aei]? (vlasni|gazd|obitelj|ljud)|vau|mijau)\b/i);
        // Pismo je napisano nakon odlaska ljubimca.
        expect(letter.writtenOn > (view.memorial.deathDate ?? "")).toBe(true);
      }
    }
    expect(bodies.size).toBe(EXAMPLE_PETS.length);
  });

  it("tekstovi primjera ne nose iznos i besplatni spomen opisuju s „do 2 fotografije”", () => {
    expect(JSON.stringify(marketing.example)).not.toMatch(/\d+\s*€/);
    expect(JSON.stringify(memorialText.gestureOffer)).not.toMatch(/\d+\s*€/);
    expect(memorialText.gestureOffer.from).toContain("{price}");
    // Uz cijenu „od” stoji najkraća gesta (7 dana): rečenica mora nositi trajanja, ne obećavati trajnost.
    for (const duration of ["7 dana", "30 dana", "godinu dana"]) {
      expect(memorialText.gestureOffer.about).toContain(duration);
    }
    expect(memorialText.gestureOffer.about).not.toMatch(/(trajno|zauvijek|koja ostaje na spomenu\.)/i);
    for (const text of [
      marketing.example.switch.freeNote,
      wizard.review.free.body,
      wizard.review.saved.freeShows,
      marketing.pricing.tiers.free.features.join(" "),
    ]) {
      expect(text.toLowerCase()).toContain(`do ${FREE_PHOTO_LIMIT} fotografije`);
    }
  });
});

describe("primjer: oznaka i poveznica na besplatnu inačicu", () => {
  it("oznaka vrijedi za obje inačice, pa ne spominje plaćeni Memorijal", () => {
    expect(common.exampleBadge).toBe("Primjer spomena · izmišljeni ljubimac");
  });

  it("paket se bira iza znaka #, a poslužitelj uvijek šalje istu stranicu s Memorijalom", () => {
    expect(FREE_EXAMPLE_HREF).toBe("/primjer#besplatni");
    // Dijelovi primjera na koje vode druge stranice ne smiju otvoriti besplatnu inačicu.
    expect(["#pisma", "#vremenska-crta", "#knjiga"]).not.toContain(FREE_EXAMPLE_HASH);
    const html = renderToStaticMarkup(createElement(ExampleTiers, { free: "BESPLATNI", paid: "PLACENI" }));
    expect(html).toBe("PLACENI");
  });
});

describe("sljedeći koraci nakon kupnje Memorijala", () => {
  const memorial = { id: "11111111-1111-4111-8111-111111111111", slug: "medo-abc", visibility: "public" as const };

  it("tri do četiri koraka, svaki s tekstom i bez upita u adresi", () => {
    for (const visibility of ["public", "unlisted", "private"] as const) {
      for (const anonymous of [false, true]) {
        const steps = memorialNextSteps({ ...memorial, visibility }, anonymous);
        expect(steps.length).toBeGreaterThanOrEqual(3);
        expect(steps.length).toBeLessThanOrEqual(4);
        for (const step of steps) {
          expect(checkout.success.nextSteps[step.key].title).not.toBe("");
          expect(checkout.success.nextSteps[step.key].body).not.toBe("");
          // Stranica zahvale se mjeri: u poveznicama nema upita ni ključa za dijeljenje.
          expect(step.href ?? "").not.toMatch(/[?#]/);
        }
      }
    }
  });

  it("vlasnik s nepotvrđenom adresom ne dobiva poveznice u račun", () => {
    for (const visibility of ["public", "unlisted", "private"] as const) {
      const steps = memorialNextSteps({ ...memorial, visibility }, true);
      expect(steps.some((step) => step.href?.startsWith("/moji-ljubimci"))).toBe(false);
      expect(steps.find((step) => step.key === "reminders")?.href).toBeNull();
    }
  });

  it("privatni spomen se ne nudi za dijeljenje poveznicom, nego za pozivanje obitelji", () => {
    const steps = memorialNextSteps({ ...memorial, visibility: "private" }, false);
    expect(steps.map((step) => step.key)).toEqual(["story", "photos", "reminders", "invite"]);
    expect(steps.some((step) => step.href?.startsWith("/spomen/"))).toBe(false);
    expect(memorialNextSteps(memorial, false).at(-1)).toEqual({ key: "share", href: "/spomen/medo-abc" });
  });

  it("tekst koraka ne požuruje", () => {
    expect(JSON.stringify(checkout.success.nextSteps)).not.toMatch(/odmah|još danas|požuri|samo sada|ističe|\d+\s*€/i);
  });
});

describe("objava besplatnog spomena", () => {
  const admin = adminClient();
  let owner: TestUser;

  beforeAll(async () => {
    owner = await createUser("objava-oznake");
  });
  beforeEach(() => {
    session.viewer = { id: owner.id, email: owner.email ?? null, isAnonymous: false } as Viewer;
    session.client = owner.client;
    vi.mocked(updateTag).mockClear();
  });
  afterAll(async () => {
    await cleanupUsers();
  });

  it("osvježava spomen, sitemap, Livadu i cvjetove Velike livade", async () => {
    const id = await createDraft(owner.client, "Testni Medo");
    await expect(wizardActions.publishFreeAction(id, { error: null }, new FormData())).rejects.toThrow("REDIRECT:/spomen/");
    const { data } = await admin.from("memorials").select("status, tier, visibility, slug").eq("id", id).single();
    expect(data).toMatchObject({ status: "published", tier: "free", visibility: "public" });
    for (const tag of [`memorial:${id}`, `memorial-slug:${data!.slug}`, "sitemap", "livada", "livada-tragovi"]) {
      expect(updateTag).toHaveBeenCalledWith(tag);
    }
  });

  it("neuspjela objava (tuđi nacrt) ne osvježava ništa i ništa ne objavljuje", async () => {
    const stranger = await createUser("objava-oznake-tudji");
    const foreign = await createDraft(stranger.client, "Tuđi");
    const result = await wizardActions.publishFreeAction(foreign, { error: null }, new FormData());
    expect(result.error).not.toBeNull();
    expect(updateTag).not.toHaveBeenCalled();
    const { data } = await admin.from("memorials").select("status").eq("id", foreign).single();
    expect(data?.status).toBe("draft");
  });

  it("stara akcija koja je paket objavljivala bez izbora vidljivosti više ne postoji", () => {
    expect(Object.keys(wizardActions)).not.toContain("applyEntitlementAndPublishAction");
  });
});
