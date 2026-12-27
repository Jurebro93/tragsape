import { describe, expect, it, vi } from "vitest";

/** Galerija ljubimaca: javni broj, pravila za tekst koji se vidi odmah, adrese i tekstovi e-mailova (bez baze). */

vi.mock("next/cache", () => ({ revalidateTag: vi.fn(), cacheLife: vi.fn(), cacheTag: vi.fn() }));

import {
  checkGalleryComment,
  galleryImageSrc,
  galleryPhotoPath,
  isBlockedText,
  isGalleryReaction,
  parseGalleryNo,
} from "@/lib/pet-gallery";
import { checkPetName, checkSentence } from "@/lib/pet-photos";
import { petGallery } from "@/messages/hr/pet-gallery";
import { petGalleryEmail } from "@/messages/hr/pet-gallery-email";
import { petPhotos } from "@/messages/hr/pet-photos";
import { REPORT_REASONS } from "@/server/pet-gallery";

describe("javni broj", () => {
  it("prima samo pozitivan cijeli broj koji stane u bazu", () => {
    expect([parseGalleryNo("7"), parseGalleryNo(7), parseGalleryNo("999999999")]).toEqual([7, 7, 999_999_999]);
    for (const value of ["0", "007", "-1", "1.5", "1e3", " 7", "7 or 1=1", "1000000000", "", null, undefined, NaN, Infinity, 1.5, {}, ["7"]]) {
      expect(parseGalleryNo(value), String(value)).toBeNull();
    }
  });

  it("u adresama je samo broj", () => {
    expect([galleryPhotoPath(7), galleryImageSrc(7, "thumb")]).toEqual(["/pokazi-ljubimca/7", "/pokazi-ljubimca/slika/7/thumb"]);
  });
});

describe("tekst koji se vidi odmah", () => {
  it("poveznice, adrese i telefoni ne prolaze, ni u komentaru ni u rečenici", () => {
    for (const text of ["https://primjer.hr/x", "www.primjer.hr", "Kupi na primjer.shop", "ana@primjer.hr", "+385 91 123 4567", "Zovi 00385 91 1234567", "Zovi 091 234 5678", "0912345678", "(01) 2345 678", "098/123-456", "021 345 67 89", "t.me/grupa", "Vidi primjer.eu"]) {
      expect(isBlockedText(text), text).toBe(true);
      expect(checkGalleryComment("Ana", text), text).toEqual({ ok: false, reason: "blocked" });
      expect(checkSentence(text), text).toEqual({ ok: false, reason: "blocked" });
    }
  });

  it("običan tekst s brojevima i interpunkcijom prolazi", () => {
    for (const text of ["Ima 12 godina i 3 mjeseca.", "Rođen 14.2.2015.", "Voli šetnju...i spavanje!", "Čuva nas od 2009. do 2024.", "Ana i Iva :)", "01.02.2015. - 05.06.2023.", "05/2015-07/2023", "Od 01/02/2015 do 03/04/2024", "Došao je k meni.To je bilo davno."]) {
      expect(isBlockedText(text), text).toBe(false);
    }
  });

  it("poveznica se prepozna i s nastavkom susjedne zemlje, s bilo kojim nastavkom ispred kose crte i s našim slovima", () => {
    for (const text of ["Kupi jeftino na primjer.rs", "primjer.ba/akcija", "primjer.de", "PRIMJER.SI", "Vidi primjer.top", "primjer.xyzabc/x", "kupi24.click/a", "noć.hr"]) {
      expect(isBlockedText(text), text).toBe(true);
    }
    for (const text of ["Dobar je.Si li i ti tu?", "Lijep je.De, dođi.", "Zove se Miki.hrčak je.", "Rođen 5.mj/2015.", "Teška 5.kg/dan", "Voli i/ili ne voli."]) {
      expect(isBlockedText(text), text).toBe(false);
    }
  });

  it("nevidljivi znakovi i drugačije zapisana slova ne skrivaju poveznicu, telefon ni psovku", () => {
    for (const text of [
      "prim\u200bjer.c\u200bom",
      "w\u200bww.primjer.co\u200bm",
      "ht\u200btps\u200b://primjer.c\u200bom/x",
      "primjer.c\u00adom",
      "primjer\ufeff.com",
      "ku\u200brac",
      "ku\u00adrac",
      "ku\u3164rac",
      "ku\u0336rac",
      "ｋｕｒａｃ",
      "ｐｒｉｍｊｅｒ．ｃｏｍ",
      "k u r a c",
      "k.u.r.a.c",
      "Baš je k-u-r-a-c, eto",
      "zovi 091\u200b 234\u200b 5678",
      "zovi 0\ufe0f\u20e39\ufe0f\u20e31\ufe0f\u20e3 234 5678",
      "091.234.56.78",
      "098.123.4567",
      "+385.91.234.5678",
    ]) {
      expect(isBlockedText(text), JSON.stringify(text)).toBe(true);
      expect(checkGalleryComment("Ana", text), JSON.stringify(text)).toEqual({ ok: false, reason: "blocked" });
      expect(checkSentence(text), JSON.stringify(text)).toEqual({ ok: false, reason: "blocked" });
    }
    for (const text of ["I u toj kući i s njom.", "Volim ga +1 !!!!!!!!", "Rođen 02.2015. - 07.2023.", "Tata, mama i ja: A. B. C."]) {
      expect(isBlockedText(text), text).toBe(false);
    }
  });

  it("nevidljivi znakovi se ne spremaju, a emoji ostaju čitavi", () => {
    expect(checkGalleryComment("A\u200bna", "Li\u00adjep\u202e je\u2066!")).toEqual({ ok: true, author: "Ana", text: "Lijep je!" });
    expect(checkSentence("\u202eVoli\u200b prozor.")).toEqual({ ok: true, sentence: "Voli prozor." });
    expect(checkPetName("Đu\u200bro")).toEqual({ ok: true, name: "Đuro" });
    for (const emoji of ["❤️", "🐶", "👩‍❤️‍👨", "🧔🏻‍♂️", "🏳️‍🌈"]) {
      expect(checkGalleryComment("Ana", `Lijep ${emoji}`), emoji).toEqual({ ok: true, author: "Ana", text: `Lijep ${emoji}` });
      expect(checkSentence(`Lijep ${emoji}`), emoji).toEqual({ ok: true, sentence: `Lijep ${emoji}` });
    }
    for (const blank of ["\u200b\u200b", "\u3164", "\u2800", "\u115f \uffa0", "\u200d"]) {
      expect(checkGalleryComment("Ana", blank), JSON.stringify(blank)).toEqual({ ok: false, reason: "empty" });
      expect(checkGalleryComment(blank, "Lijep je."), JSON.stringify(blank)).toEqual({ ok: false, reason: "author" });
      expect(checkSentence(blank), JSON.stringify(blank)).toEqual({ ok: false, reason: "empty" });
      expect(checkPetName(blank), JSON.stringify(blank)).toEqual({ ok: false, reason: "empty" });
    }
  });

  it("ni ime ne može biti adresa stranice", () => {
    for (const name of ["kupi.com", "KUPI.HR", "primjer.rs", "kupi.c\u200bom", "k.u.r.a.c", "ｋｕｒａｃ"]) {
      expect(checkPetName(name), name).toEqual({ ok: false, reason: "blocked" });
      expect(checkGalleryComment(name, "Lijep je."), name).toEqual({ ok: false, reason: "blocked" });
    }
    for (const name of ["Dr. Šapa", "A.B.", "Sv. Roko", "Mr.Medo", "Dž.Dž."]) {
      expect(checkPetName(name), name).toEqual({ ok: true, name });
    }
  });

  it("komentar čuva redove, ali bez kontrolnih znakova i s najviše jednim praznim redom", () => {
    expect(checkGalleryComment(" Ana ", " Lijep  je.\r\n\r\n\r\n\r\nPozdrav\u0000! ")).toEqual({ ok: true, author: "Ana", text: "Lijep je.\n\nPozdrav!" });
    expect(checkGalleryComment("Ana", "č".repeat(500)).ok).toBe(true);
    expect(checkGalleryComment("Ana", "č".repeat(501))).toEqual({ ok: false, reason: "long" });
    expect(checkGalleryComment("", "Lijep je.")).toEqual({ ok: false, reason: "author" });
    expect(checkGalleryComment("Ana", null)).toEqual({ ok: false, reason: "empty" });
  });
});

describe("dogovor s tekstovima", () => {
  it("reakcije i razlozi prijave imaju iste oznake na stranici i na poslužitelju", () => {
    expect(Object.keys(petGallery.report.reasons)).toEqual([...REPORT_REASONS]);
    expect(Object.keys(petGallery.reactions.names).every(isGalleryReaction)).toBe(true);
    expect(isGalleryReaction("palac")).toBe(false);
  });

  it("dopuštenja su odvojena: stranica bez društvenih mreža, i obrnuto", () => {
    expect(petPhotos.form.consent).toContain("tragsape.com");
    expect(petPhotos.form.consent).not.toMatch(/Facebook|Instagram|oglas/);
    expect(petPhotos.form.social).toMatch(/Facebook.*Instagram.*oglas/);
    for (const text of [petPhotos.form.consent, petPhotos.form.social]) {
      expect(text).toMatch(/povući u svakom trenutku/);
    }
  });

  it("e-mailovi ne nude ništa na prodaju, a poveznica za povlačenje je uz objavu i u pozivu", () => {
    expect(JSON.stringify(petGalleryEmail)).not.toMatch(/Memorijal|Livad|(?<!u)spomen|popust|zauvijek|cjenik/i);
    expect(petGalleryEmail.published.footnote).toContain("{url}");
    expect(petGalleryEmail.inviteInPosted.link).toContain("{url}");
  });
});
