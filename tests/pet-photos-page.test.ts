import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

/** Stranica „Pokaži nam svog ljubimca”: galerija, obrazac, zahvala i povlačenje (bez baze i bez preglednika). */

const mocks = vi.hoisted(() => ({ withdrawPetPhoto: vi.fn(), updateTag: vi.fn(), listGallery: vi.fn() }));
vi.mock("next/cache", () => ({ updateTag: mocks.updateTag }));
vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/navigation")>()),
  useRouter: () => ({ replace: vi.fn() }),
}));
vi.mock("@/server/pet-photos", () => ({ withdrawPetPhoto: mocks.withdrawPetPhoto }));
vi.mock("@/server/pet-gallery", () => ({ GALLERY_TAG: "galerija", listGallery: mocks.listGallery }));

import { metadata as withdrawMetadata } from "@/app/pokazi-ljubimca/povuci/page";
import { withdrawPhotoAction } from "@/app/pokazi-ljubimca/povuci/actions";
import PublishPetPage from "@/app/pokazi-ljubimca/objavi/page";
import PetGalleryPage, { metadata } from "@/app/pokazi-ljubimca/page";
import { downscalePhoto } from "@/components/downscale-photo";
import { checkPhotoForm, PHOTO_FORM_FIELDS, readPhotoResponse, serverPhotoErrors } from "@/components/pet-photos/form-logic";
import { PetPhotoForm } from "@/components/pet-photos/photo-form";
import { PhotoSent } from "@/components/pet-photos/photo-sent";
import { WithdrawForm } from "@/components/pet-photos/withdraw-form";
import { PET_PHOTO_ERRORS } from "@/lib/pet-photos";
import { petGallery } from "@/messages/hr/pet-gallery";
import { petPhotos } from "@/messages/hr/pet-photos";

const VALID = { name: "Đuro", species: "pas", living: "da", sentence: "Krade čarape.", email: "ana@primjer.hr", consent: "on" };

function data(values: Record<string, string>): FormData {
  const form = new FormData();
  for (const [key, value] of Object.entries(values)) form.set(key, value);
  return form;
}

describe("provjera obrasca", () => {
  it("prazan obrazac javlja sva obavezna polja, a ispravan nijedno", () => {
    expect(Object.keys(checkPhotoForm(new FormData(), false))).toEqual([...PHOTO_FORM_FIELDS]);
    expect(checkPhotoForm(data(VALID), true)).toEqual({});
  });

  it("svako neispravno polje javlja svoju grešku; društvene mreže i newsletter nisu obavezni", () => {
    const wrong = { name: "Medo1", species: "zmaj", living: "možda", sentence: " \n ", email: "ana@", consent: "" };
    for (const [key, value] of Object.entries(wrong)) {
      expect(checkPhotoForm(data({ ...VALID, [key]: value }), true), key).toEqual({ [key]: key });
    }
    expect(checkPhotoForm(data(VALID), false)).toEqual({ photo: "photo" });
    // Rečenica se vidi odmah, pa u njoj ne može stajati poveznica.
    expect(checkPhotoForm(data({ ...VALID, sentence: "Više na www.primjer.hr" }), true)).toEqual({ sentence: "sentence" });
  });

  it("svaka greška poslužitelja ima mjesto: uz polje ili uz gumb", () => {
    const places = [...PHOTO_FORM_FIELDS, "form"];
    for (const error of PET_PHOTO_ERRORS) {
      const [place, ...rest] = Object.entries(serverPhotoErrors(error));
      expect(rest).toEqual([]);
      expect(places).toContain(place[0]);
      expect(place[1]).toBe(error);
    }
    expect(serverPhotoErrors("size")).toEqual({ photo: "size" });
    expect(serverPhotoErrors("rate")).toEqual({ form: "rate" });
  });

  it("odgovor koji nije naš vrijedi kao neuspjelo slanje, a ne kao uspjeh", () => {
    expect(readPhotoResponse({ status: "sent", no: 7 })).toEqual({ status: "sent", no: 7 });
    expect(readPhotoResponse({ status: "sent", no: null })).toEqual({ status: "sent", no: null });
    expect(readPhotoResponse({ error: "type" })).toEqual({ error: "type" });
    for (const body of [null, undefined, "", "<html>", {}, { error: "nepoznato" }]) {
      expect(readPhotoResponse(body)).toEqual({ error: "failed" });
    }
  });

  it("fotografiju koju preglednik ne zna otvoriti šalje kakva jest", async () => {
    const file = new File(["x"], "slika.heic", { type: "image/heic" });
    expect(await downscalePhoto(file)).toBe(file);
  });
});

describe("obrazac", () => {
  const html = renderToStaticMarkup(createElement(PetPhotoForm));

  it("ništa nije unaprijed odabrano, a gumb čeka da stranica oživi", () => {
    expect(html).not.toMatch(/ checked/);
    expect(html).toMatch(/<button[^>]*type="submit"[^>]*disabled/);
    expect(html.match(/type="radio"[^>]*name="living"/g)).toHaveLength(2);
  });

  it("prikazuje točno one tekstove dopuštenja i newslettera koji se spremaju, svaki uz svoju kvačicu", () => {
    for (const name of ["consent", "social", "newsletter"] as const) {
      expect(html).toContain(petPhotos.form[name]);
      expect(html.match(new RegExp(`name="${name}"`, "g"))).toHaveLength(1);
    }
  });

  it("dodir na fotoaparat ili sličicu prolazi do polja za datoteku ispod njih", () => {
    expect(html).toMatch(/<input[^>]*type="file"[^>]*\/><span class="pointer-events-none/);
  });

  it("čitač zaslona uz polje pročita i uputu ispod njega", () => {
    for (const field of ["photo", "sentence", "email"]) {
      expect(html).toContain(`aria-describedby="ljubimac-${field}-uputa"`);
      expect(html).toContain(`id="ljubimac-${field}-uputa"`);
    }
  });
});

describe("stranica", () => {
  const photo = {
    no: 7, petName: "Žućo", species: "pas", living: true, sentence: "Čuva kauč.", width: 1200, height: 900,
    publishedAt: "2026-12-27T10:00:00Z", reactions: { srce: 2, sapa: 0, zagrljaj: 0 }, comments: 1,
  };
  const mainOf = (html: string) => html.slice(html.indexOf("<main"), html.indexOf("</main>"));
  const gallery = async (photos: unknown[]) => {
    mocks.listGallery.mockResolvedValue(photos);
    return mainOf(renderToStaticMarkup(await PetGalleryPage()));
  };

  it("galerija zahvaljuje, vodi na obrazac i prikazuje fotografije; u adresi je broj, nikad ime", async () => {
    const main = await gallery([photo]);
    expect(main).toContain('href="/pokazi-ljubimca/objavi"');
    expect(main).toContain(petGallery.list.thanks);
    expect(main).toContain("Žućo");
    expect(main).toContain("Čuva kauč.");
    expect(main).toContain('href="/pokazi-ljubimca/7"');
    expect(main).toContain("/pokazi-ljubimca/slika/7/");
    expect(main).not.toMatch(/(?:href|src)="[^"]*(?:Žućo|%C5%BDu%C4%87o)/i);
  });

  it("Jacky je u galeriji i dok je prazna, bez oznake izmišljenog primjera", async () => {
    const main = await gallery([]);
    expect(main).toContain("Jacky");
    expect(main).not.toMatch(/izmišljen|>primjer/i);
  });

  it("iznad ponude za ljubimce kojih više nema nema cijena ni prodaje, a opis stane u rezultat tražilice", async () => {
    for (const main of [await gallery([photo]), mainOf(renderToStaticMarkup(createElement(PublishPetPage)))]) {
      expect(main.split('aria-labelledby="ponuda-spomena"')[0]).not.toMatch(/€|popust|cijen|memorijal|spomen/i);
      expect(main.match(/<h1/g)).toHaveLength(1);
    }
    expect((metadata.description ?? "").length).toBeLessThanOrEqual(160);
    expect(metadata.alternates?.canonical).toBe("/pokazi-ljubimca");
  });
});

describe("zahvala", () => {
  const sent = { name: "Đuro", email: "ana@primjer.hr", newsletter: false, url: "blob:x" };
  const render = (living: boolean, no: number | null = 7) =>
    renderToStaticMarkup(createElement(PhotoSent, { photo: { ...sent, living, no }, onAgain: () => undefined }));

  it("vodi na objavljenu fotografiju; onu koja čeka pregled ne predstavlja kao objavljenu", () => {
    expect(render(true)).toContain('href="/pokazi-ljubimca/7"');
    const waiting = render(true, null);
    expect(waiting).toContain(petPhotos.sent.waitingTitle);
    expect(waiting).not.toContain(petPhotos.sent.title);
    expect(waiting).not.toMatch(/href="\/pokazi-ljubimca\/\d/);
  });

  it("uz živog ljubimca ne spominje ni Livadu ni spomen", () => {
    const html = render(true);
    expect(html).toContain(petPhotos.sent.again);
    expect(html).not.toMatch(/livad|cvijet|spomen/i);
  });

  it("uz ljubimca kojeg više nema nudi cvijet, a ime putuje samo iza znaka #", () => {
    const link = render(false).match(/href="(\/livada[^"]*)"/)?.[1] ?? "";
    expect(link).toContain("#trag&amp;ime=%C4%90uro");
    expect(link).not.toContain("?");
  });
});

describe("povlačenje", () => {
  const render = (token: string) => renderToStaticMarkup(createElement(WithdrawForm, { token, action: async (state) => state }));
  const run = (kljuc: string) => withdrawPhotoAction({ status: "idle" }, data({ kljuc }));

  beforeEach(() => {
    mocks.withdrawPetPhoto.mockReset();
    mocks.updateTag.mockClear();
  });

  it("traži klik na gumb i ne indeksira se; bez ključa odmah kaže da poveznica nije ispravna", () => {
    expect(render("kljuc")).toContain(petPhotos.withdraw.button);
    expect(render("")).toContain(petPhotos.withdraw.invalid);
    expect(render("")).not.toContain("<button");
    expect(withdrawMetadata.robots).toEqual({ index: false, follow: false });
    expect(mocks.withdrawPetPhoto).not.toHaveBeenCalled();
  });

  it("razlikuje povučenu, već objavljenu, nepoznatu i neuspjelu", async () => {
    mocks.withdrawPetPhoto.mockResolvedValueOnce({ posted: false });
    expect(await run("a")).toEqual({ status: "done" });
    mocks.withdrawPetPhoto.mockResolvedValueOnce({ posted: true });
    expect(await run("a")).toEqual({ status: "posted" });
    expect(mocks.updateTag.mock.calls).toEqual([["galerija"], ["galerija"]]);
    mocks.withdrawPetPhoto.mockResolvedValueOnce(null);
    expect(await run("a")).toEqual({ status: "invalid" });
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    mocks.withdrawPetPhoto.mockRejectedValueOnce(new Error("baza"));
    expect(await run("a")).toEqual({ status: "failed" });
    log.mockRestore();
  });
});
