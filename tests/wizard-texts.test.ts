import { describe, expect, it } from "vitest";
import { account } from "@/messages/hr/account";
import { checkout } from "@/messages/hr/checkout";
import { common } from "@/messages/hr/common";
import { marketing } from "@/messages/hr/marketing";
import { memorial } from "@/messages/hr/memorial";
import { owner } from "@/messages/hr/owner";
import { storyHelper } from "@/messages/hr/story-helper";
import { wizard } from "@/messages/hr/wizard";

/**
 * Tekstovi izrade i spomena (odluke vlasnika 25. 12. 2026.): prvi zaslon izrade kaže što se izrađuje,
 * nazivi su svugdje isti i ništa se ne obećava zauvijek.
 */

describe("prvi korak izrade", () => {
  const screen = `${wizard.pet.heading} ${wizard.pet.intro} ${wizard.pet.emailNote}`;
  const page = `${wizard.meta.title} ${wizard.meta.description}`;

  it("i zaslon i opis stranice kažu: spomen, ljubimac kojeg više nema, besplatno, e-mail tek pri objavi", () => {
    for (const text of [screen, page]) {
      expect(text).toMatch(/[Ss]pomen/);
      expect(text).toMatch(/ljubimca kojeg više nema/);
      expect(text).toMatch(/besplatno/);
      expect(text).toMatch(/[Ee]-mail upisuješ tek pri objavi/);
    }
  });

  it("opis stranice stane u rezultat tražilice", () => {
    expect(wizard.meta.description.length).toBeLessThanOrEqual(160);
  });
});

describe("što se plaća, kaže se unaprijed", () => {
  it("dio „Više o ljubimcu” izrijekom spominje plaćeni Memorijal", () => {
    expect(wizard.story.more.note).toMatch(/plaćeni Memorijal/);
  });

  it("napomene na besplatnom spomenu kažu da se Memorijal plaća", () => {
    const { action, ...notes } = owner.paidNote;
    expect(action).toContain("Memorijal");
    for (const note of [
      ...Object.values(notes),
      account.theme.freeNote,
      account.privacy.freeNote,
      account.package.upgradeFree,
      storyHelper.paidNote,
      storyHelper.errors.paid,
    ]) {
      expect(note).toMatch(/plaćen(i|im) Memorijal/);
    }
  });

  it("besplatni spomen i na izboru paketa kaže da ga vidi svatko", () => {
    expect(wizard.review.free.body).toContain("Uvijek javan: može ga vidjeti svatko.");
  });

  it("podsjetnici se svugdje zovu isto: rođendan, dan dolaska i godišnjica", () => {
    const pricing = marketing.pricing.tiers.memorial.features.find((feature) => feature.includes("podsjetnici"));
    for (const text of [pricing, wizard.review.paid.memorialBody, wizard.review.paid.reminders, checkout.success.nextSteps.reminders.body]) {
      expect(text).toMatch(/rođendan, dan dolaska/);
    }
  });

  it("opis Memorijala na pregledu nabraja sve što kupac dobiva", () => {
    for (const part of ["50 fotografija", "životna priča", "karakter", "vremenska crta", "pisma", "Obitelj", "tko vidi spomen", "QR kod", "podsjetnici"]) {
      expect(wizard.review.paid.memorialBody).toContain(part);
    }
  });

  it("uz polje za e-mail nema podsjetnika: oni dolaze tek s Memorijalom", () => {
    expect(wizard.review.emailField.hint).not.toMatch(/podsjetni/i);
  });

  it("ponuda e-mailom ne obećava zauvijek", () => {
    expect(JSON.stringify(owner.upgradeOffer)).not.toMatch(/zauvijek|trajno/i);
    expect(owner.upgradeOffer.intro).toContain("ostaje besplatan");
    expect(owner.upgradeOffer.intro).toContain("plaćeni Memorijal");
  });
});

describe("nazivi", () => {
  const files = { checkout, common, memorial, owner, wizard };

  for (const [name, messages] of Object.entries(files)) {
    it(`${name}: jedno ime za livadu, „cvijet” umjesto „trag”, Memorijal velikim slovom`, () => {
      const text = JSON.stringify(messages)
        // „Trag” ostaje u imenu servisa i u sloganu.
        .replace(/Trag(a|u|om)? šape/g, "")
        .replaceAll(common.tagline, "");
      expect(text).not.toMatch(/velik\p{L}* livad/iu);
      expect(text).not.toMatch(/(?<!\p{L})trag(a|u|om|ovi|ova|ove|ovima)?(?!\p{L})/iu);
      expect(text).not.toMatch(/osnovn\p{L}* spomen/iu);
      // Ključevi i nazivi proizvoda (memorial, memorial_portrait) su engleski, pa ih ovo ne dira.
      expect(text).not.toMatch(/(?<!\p{L})memorijal/u);
    });
  }
});
