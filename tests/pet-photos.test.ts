import { describe, expect, it } from "vitest";
import { TRACKED_EVENTS } from "@/components/consent/track-event";
import { MEADOW_SPECIES } from "@/lib/meadow";
import { checkEmail, checkPetName, checkPostUrl, checkSentence, PET_PHOTO_ERRORS } from "@/lib/pet-photos";
import { petPhotos } from "@/messages/hr/pet-photos";

/** „Pokaži nam svog ljubimca”: provjere polja, adresa objave i tekstovi (bez baze). */

describe("polja obrasca", () => {
  it("ime ljubimca ima ista pravila kao cvijet na Livadi", () => {
    expect(checkPetName("  Đuro   Ćiro ")).toEqual({ ok: true, name: "Đuro Ćiro" });
    expect(checkPetName("a".repeat(30)).ok).toBe(true);
    for (const value of ["", "   ", "a".repeat(31), "Medo123", "www.primjer.hr", "Medo <b>", null, 7]) {
      expect(checkPetName(value).ok, String(value)).toBe(false);
    }
  });

  it("rečenica ima od 1 do 200 znakova, u jednom retku", () => {
    expect(checkSentence(" Spava\n na  kauču. ")).toEqual({ ok: true, sentence: "Spava na kauču." });
    // Broje se znakovi kako ih vidi čovjek: č se može poslati i kao dva znaka.
    expect(checkSentence("c\u030c".repeat(200))).toEqual({ ok: true, sentence: "č".repeat(200) });
    expect(checkSentence("č".repeat(201))).toEqual({ ok: false, reason: "long" });
    // Nulti znak baza odbija, pa postaje razmak.
    expect(checkSentence("Spava\u0000na\u0007kauču.")).toEqual({ ok: true, sentence: "Spava na kauču." });
    for (const value of ["", " \n ", "\u0000", undefined, 5]) {
      expect(checkSentence(value)).toEqual({ ok: false, reason: "empty" });
    }
  });

  it("e-mail se sprema malim slovima", () => {
    expect(checkEmail(" Ana.Horvat@Primjer.HR ")).toEqual({ ok: true, email: "ana.horvat@primjer.hr" });
    for (const value of ["", "ana", "ana@primjer", "ana @primjer.hr", `${"a".repeat(250)}@a.hr`, null]) {
      expect(checkEmail(value).ok, String(value)).toBe(false);
    }
    expect(checkEmail("ana+pas.o'neil_1@primjer.hr").ok).toBe(true);
  });

  it("adresa ne može nositi drugu adresu, popis ni zaglavlje", () => {
    for (const value of [
      "x<ana@primjer.hr>",
      "x,ana@primjer.hr",
      "x;ana@primjer.hr",
      '"x"ana@primjer.hr',
      "ana(x)@primjer.hr",
      "ana@primjer.hr\r\nBcc: iva@primjer.hr",
      "ana\u0000@primjer.hr",
      "ana\u200b@primjer.hr",
    ]) {
      expect(checkEmail(value).ok, JSON.stringify(value)).toBe(false);
    }
  });
});

describe("adresa objave", () => {
  it("prima samo Facebook i Instagram preko https-a", () => {
    for (const url of [
      "https://www.facebook.com/tragsape/posts/123",
      "https://facebook.com/photo/?fbid=1&set=a.2",
      "https://www.instagram.com/p/AbC/",
    ]) {
      expect(checkPostUrl(` ${url} `)).toEqual({ ok: true, url });
    }
  });

  it("odbija sve ostalo, i adresu koja samo sliči", () => {
    for (const url of [
      "",
      "facebook.com/tragsape",
      "http://www.facebook.com/tragsape",
      "https://www.facebook.com/",
      "https://www.facebook.com.primjer.hr/x",
      "https://primjer.hr/https://www.facebook.com/x",
      "https://www.facebook.com@primjer.hr/x",
      "https://ime:lozinka@www.facebook.com/x",
      "https://www.facebook.com:8443/x",
      "https://m.facebook.com/x",
      "javascript:alert(1)//www.facebook.com/",
      `https://www.facebook.com/${"a".repeat(500)}`,
      null,
    ]) {
      expect(checkPostUrl(url), String(url)).toEqual({ ok: false });
    }
  });
});

describe("tekstovi", () => {
  it("svaka greška ima poruku, a baza i obrazac imaju iste vrste", () => {
    expect(Object.keys(petPhotos.errors).sort()).toEqual([...PET_PHOTO_ERRORS].sort());
    expect([...MEADOW_SPECIES]).toEqual(["pas", "macka", "kunic", "ptica", "drugo"]);
  });

  it("svako dopuštenje kaže što smijemo, gdje, i da se može povući", () => {
    for (const part of ["Fotografija je moja", "javno vidi", "tragsape.com", "imenom ljubimca", "rečenicom", "komentirati", "povući"]) {
      expect(petPhotos.form.consent).toContain(part);
    }
    for (const part of ["Facebook i Instagram", "imenom ljubimca", "rečenicom", "oglasu", "povući"]) {
      expect(petPhotos.form.social).toContain(part);
    }
  });

  it("e-mailovi vlasniku fotografije ništa ne nude i ne obećavaju", () => {
    const { received, posted } = petPhotos.email;
    expect(JSON.stringify({ received, posted })).not.toMatch(/Memorijal|Livad|(?<!u)spomen|popust|zauvijek|cjenik/i);
  });
});

it("događaj mjerenja ima dogovorene nazive", () => {
  expect(TRACKED_EVENTS.petPhoto).toEqual({ pixel: "PoslanaFotografija", ga: "poslana_fotografija" });
});
