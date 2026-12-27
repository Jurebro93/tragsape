import { createElement, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { GalleryPhoto } from "@/lib/pet-gallery";

/** Galerija ljubimaca: popis, stranica fotografije, komentari i poveznica vlasnika (bez baze i bez preglednika). */

const mocks = vi.hoisted(() => ({
  listGallery: vi.fn(),
  getGalleryPhoto: vi.fn(),
  listGalleryComments: vi.fn(),
  getOwnPhoto: vi.fn(),
  publishToGallery: vi.fn(),
  hideOwnComment: vi.fn(),
  updateTag: vi.fn(),
  ownRow: vi.fn(),
  download: vi.fn(),
}));
vi.mock("@/server/pet-gallery", () => ({ ...mocks, GALLERY_TAG: "galerija", PET_PHOTO_BUCKET: "pet-photos" }));
vi.mock("next/cache", () => ({ updateTag: mocks.updateTag }));
vi.mock("next/navigation", async (original) => ({
  ...(await original<typeof import("next/navigation")>()),
  useRouter: () => ({ replace: vi.fn() }),
}));
vi.mock("@/server/supabase/admin", () => {
  const query = { select: () => query, eq: () => query, neq: () => query, maybeSingle: mocks.ownRow };
  return { createAdminClient: () => ({ from: () => query, storage: { from: () => ({ download: mocks.download }) } }) };
});

import PhotoNotFound from "@/app/pokazi-ljubimca/[broj]/not-found";
import { generateMetadata, default as PhotoPage } from "@/app/pokazi-ljubimca/[broj]/page";
import { hideCommentAction, publishOwnPhotoAction } from "@/app/pokazi-ljubimca/moja/actions";
import OwnPage, { metadata as ownMetadata } from "@/app/pokazi-ljubimca/moja/page";
import { GET as ownImage } from "@/app/pokazi-ljubimca/moja/slika/route";
import GalleryPage, { metadata } from "@/app/pokazi-ljubimca/page";
import {
  cardRatio,
  commentErrors,
  estimateSpans,
  parseMarked,
  photoSrcSet,
  readCommentAnswer,
  readCounts,
  rowSpan,
  shareProps,
  toggledCounts,
  withMarked,
} from "@/components/pet-gallery/gallery-logic";
import { OwnPhotoView } from "@/components/pet-gallery/own-photo";
import { petGallery } from "@/messages/hr/pet-gallery";
import { petPhotos } from "@/messages/hr/pet-photos";

const PHOTO: GalleryPhoto = {
  no: 12,
  petName: "Đuro",
  species: "pas",
  living: true,
  sentence: "Krade čarape.",
  width: 900,
  height: 1200,
  publishedAt: "2026-12-27T23:30:00Z",
  reactions: { srce: 3, sapa: 0, zagrljaj: 1 },
  comments: 2,
};
const photos = (count: number) => Array.from({ length: count }, (_, index) => ({ ...PHOTO, no: 100 - index, petName: "Medo" }));

/** Sadržaj unutar `<Suspense>` je poslužiteljska komponenta, pa se ovdje pričeka i ispiše zasebno. */
async function renderAsync(element: ReactElement): Promise<string> {
  const { type, props } = element as ReactElement<Record<string, unknown>>;
  return renderToStaticMarkup(await (type as (props: unknown) => Promise<ReactElement>)(props));
}

function findSuspended(node: unknown): ReactElement | null {
  if (Array.isArray(node)) {
    return node.map(findSuspended).find(Boolean) ?? null;
  }
  const element = node as ReactElement<{ children?: unknown; fallback?: unknown }> | null;
  if (!element || typeof element !== "object" || !element.props) return null;
  return "fallback" in element.props ? (element.props.children as ReactElement) : findSuspended(element.props.children);
}

const mainOf = (html: string) => html.slice(html.indexOf("<main"), html.indexOf("</main>"));

beforeEach(() => Object.values(mocks).forEach((mock) => mock.mockReset()));
afterEach(() => vi.restoreAllMocks());

describe("popis", () => {
  const render = async (list: GalleryPhoto[]) => {
    mocks.listGallery.mockResolvedValue(list);
    return mainOf(renderToStaticMarkup(await GalleryPage()));
  };

  it("prazna galerija izgleda dovršeno: Jacky bez reakcija i poziv na objavu", async () => {
    const main = await render([]);
    expect(mocks.listGallery).toHaveBeenCalledWith(null);
    expect(main).toContain("Jacky");
    expect(main).toContain(petGallery.list.first);
    expect(main).toContain(petGallery.list.invite.title);
    expect(main).not.toContain("aria-pressed");
    expect(main).not.toMatch(/izmišljen|>primjer/i);
  });

  it("fotografije stižu u HTML-u s imenom, rečenicom, reakcijama, komentarima i dijeljenjem", async () => {
    const main = await render([PHOTO, { ...PHOTO, no: 11, petName: "Mrvica", living: false }]);
    expect(main).toContain(petGallery.list.thanks);
    expect(main).toContain('href="/pokazi-ljubimca/12"');
    expect(main).toContain('href="/pokazi-ljubimca/12#komentari"');
    expect(main).toContain("Krade čarape.");
    expect(main).toContain('aria-label="Volim, 3"');
    expect(main.match(/aria-pressed="false"/g)).toHaveLength(6);
    expect(main).toContain("2 komentara");
    expect(main.match(new RegExp(petGallery.photo.gone, "g"))).toHaveLength(1);
    expect(main.indexOf("Jacky")).toBeLessThan(main.indexOf("Đuro"));
  });

  it("kad fotografija ima dovoljno, Jacky ide na kraj, a „Prikaži još” stoji samo uz punu stranicu", async () => {
    const some = await render(photos(8));
    expect(some.indexOf("Jacky")).toBeGreaterThan(some.lastIndexOf("Medo"));
    expect(some).not.toContain(petGallery.list.more);
    const full = await render(photos(24));
    expect(full).toContain(petGallery.list.more);
    expect(full).not.toContain("Jacky");
  });

  it("sve poveznice na objavu vode na obrazac, a staro sidro postoji i bez skripti", async () => {
    const main = await render([]);
    expect(main).toContain('href="/pokazi-ljubimca/objavi"');
    expect(main).toContain('id="posalji"');
  });

  it("ponuda za ljubimce kojih više nema stoji tek ispod fotografija i bez iznosa, a opis stane u rezultat tražilice", async () => {
    const main = await render([PHOTO]);
    const [gallery, offers] = main.split('aria-labelledby="ponuda-spomena"');
    expect(gallery).not.toMatch(/€|popust|cijen|memorijal|spomen(?!-)/i);
    expect(offers).toContain("Za ljubimca kojeg više nema");
    expect(main).not.toContain("€");
    expect(main.match(/<h1/g)).toHaveLength(1);
    expect((metadata.description ?? "").length).toBeLessThanOrEqual(160);
    expect(metadata.alternates?.canonical).toBe("/pokazi-ljubimca");
  });

  it("vanjske poveznice za dijeljenje ne nose ime, jer ovu stranicu čita mjerenje", async () => {
    const external = (await render([PHOTO])).match(/href="(?:https|viber|mailto|fb-messenger):[^"]*"/g) ?? [];
    expect(external.length).toBeGreaterThan(3);
    expect(decodeURIComponent(external.join(" "))).not.toContain("Đuro");
    expect(JSON.stringify([shareProps(PHOTO), shareProps({ ...PHOTO, living: false })])).not.toContain("Đuro");
  });
});

describe("stranica fotografije", () => {
  const props = (broj: string) => ({ params: Promise.resolve({ broj }), searchParams: Promise.resolve({}) });
  const render = (broj = "12") => renderAsync(findSuspended(PhotoPage(props(broj)))!);

  it("ne indeksira se, a slika za dijeljenje je sama fotografija", async () => {
    mocks.getGalleryPhoto.mockResolvedValue(PHOTO);
    const meta = await generateMetadata(props("12"));
    expect(meta.robots).toEqual({ index: false, follow: true });
    expect(meta.title).toBe("Đuro");
    expect(meta.openGraph?.images).toEqual([{ url: "/pokazi-ljubimca/slika/12/medium", width: 900, height: 1200, alt: "Fotografija uz ime Đuro" }]);
  });

  it("prikazuje zahvalu, komentare od najstarijeg, prijavu i poziv na objavu", async () => {
    mocks.getGalleryPhoto.mockResolvedValue(PHOTO);
    mocks.listGalleryComments.mockResolvedValue([
      { id: "a", author: "Ana", text: "Prvi", createdAt: "2026-12-27T10:00:00Z" },
      { id: "b", author: "Ivo", text: "<b>Drugi</b>", createdAt: "2026-12-27T23:30:00Z" },
    ]);
    const html = await render();
    expect(html).toContain(petGallery.photo.thanks);
    // 23:30 po UTC-u je u Zagrebu već sljedeći dan.
    expect(html).toContain("28. prosinca 2026.");
    expect(html.indexOf("Prvi")).toBeLessThan(html.indexOf("Drugi"));
    expect(html).toContain("&lt;b&gt;Drugi");
    expect(html).toContain(petGallery.report.photoLabel);
    expect(html).toContain("Prijavi komentar uz ime Ivo");
    expect(html).toContain('href="/pokazi-ljubimca/objavi"');
    expect(html).not.toMatch(/livad|cvijet/i);
  });

  it("uz ljubimca kojeg više nema umjesto poziva na objavu stoji Livada, s imenom iza znaka #", async () => {
    mocks.getGalleryPhoto.mockResolvedValue({ ...PHOTO, living: false });
    mocks.listGalleryComments.mockResolvedValue([]);
    const html = await render();
    expect(html).toContain("/livada#trag&amp;ime=%C4%90uro");
    expect(html).not.toContain('href="/pokazi-ljubimca/objavi"');
    expect(html).toContain(petGallery.photo.gone);
    // Oznaka stoji uz vrstu, a mačka i ptica su ženskog roda.
    expect(petGallery.photo.gone).not.toMatch(/\bga\b/);
  });

  it("nepostojeća, nevidljiva i neispravna adresa su „nema stranice”", async () => {
    mocks.getGalleryPhoto.mockResolvedValue(null);
    for (const broj of ["99", "0", "012", "abc", "1e3"]) {
      await expect(render(broj), broj).rejects.toMatchObject({ digest: expect.stringContaining("404") });
      expect((await generateMetadata(props(broj))).robots).toEqual({ index: false, follow: true });
    }
    // Za adresu koja nije broj baza se i ne pita.
    expect(mocks.getGalleryPhoto.mock.calls.every(([no]) => no === 99)).toBe(true);
  });
});

describe("poveznica na fotografiju koje nema", () => {
  it("vodi natrag na galeriju i na obrazac, i ne spominje spomen", () => {
    const main = mainOf(renderToStaticMarkup(createElement(PhotoNotFound)));
    expect(main).toContain(petGallery.missing.title);
    expect(main).toContain('href="/pokazi-ljubimca"');
    expect(main).toContain('href="/pokazi-ljubimca/objavi"');
    expect(main).not.toMatch(/spomen|livad/i);
  });
});

describe("poveznica vlasnika fotografije", () => {
  const TOKEN = "3f0e7a52-6a0e-4c53-9d0e-0d7a4a4f1c11";
  const own = { no: 12, petName: "Đuro", living: true, status: "none" as const, withdrawn: false, comments: [] };
  const render = (kljuc?: string) =>
    renderAsync(findSuspended(OwnPage({ params: Promise.resolve({}), searchParams: Promise.resolve(kljuc ? { kljuc } : {}) }))!);
  const form = (values: Record<string, string>) => {
    const data = new FormData();
    for (const [key, value] of Object.entries(values)) data.set(key, value);
    return data;
  };

  it("ne indeksira se; bez ključa, s krivim i nakon povlačenja nema ni slike ni gumba", async () => {
    expect(ownMetadata.robots).toEqual({ index: false, follow: false });
    mocks.getOwnPhoto.mockResolvedValue(null);
    for (const html of [await render(), await render("krivo")]) {
      expect(html).toContain(petPhotos.withdraw.invalid);
      expect(html).not.toMatch(/<img|<button/);
    }
    mocks.getOwnPhoto.mockResolvedValue({ ...own, withdrawn: true });
    const withdrawn = await render(TOKEN);
    expect(withdrawn).toContain(petGallery.own.withdrawnTitle);
    expect(withdrawn).not.toMatch(/<img|<button/);
  });

  it("fotografija bez dopuštenja za galeriju traži isti tekst kao obrazac, neoznačen", async () => {
    mocks.getOwnPhoto.mockResolvedValue(own);
    const html = await render(TOKEN);
    expect(html).toContain(petPhotos.form.consent);
    expect(html).not.toMatch(/ checked/);
    expect(html).toContain(`/pokazi-ljubimca/moja/slika?kljuc=${TOKEN}`);
    expect(html).toContain(`/pokazi-ljubimca/povuci?kljuc=${TOKEN}`);
  });

  it("vidljiva ima poveznicu i skrivanje komentara, a sakrivena samo objašnjenje", () => {
    const view = (status: "visible" | "hidden") =>
      renderToStaticMarkup(
        createElement(OwnPhotoView, {
          token: TOKEN,
          photo: { ...own, status, comments: [{ id: "a", author: "Ana", text: "Bok", createdAt: "2026-12-27T10:00:00Z" }] },
          publish: async (state) => state,
          hide: async (state) => state,
        }),
      );
    expect(view("visible")).toContain('href="/pokazi-ljubimca/12"');
    expect(view("visible")).toContain("Sakrij komentar uz ime Ana");
    expect(view("visible")).not.toContain(petPhotos.form.consent);
    expect(view("hidden")).toContain(petGallery.own.status.hidden);
    expect(view("hidden")).not.toContain('href="/pokazi-ljubimca/12"');
  });

  it("bez kvačice se ništa ne objavljuje; uspjeh osvježava galeriju", async () => {
    expect(await publishOwnPhotoAction({ status: "idle" }, form({ kljuc: TOKEN }))).toEqual({ status: "consent" });
    expect(mocks.publishToGallery).not.toHaveBeenCalled();
    const run = () => publishOwnPhotoAction({ status: "idle" }, form({ kljuc: TOKEN, consent: "on" }));
    mocks.publishToGallery.mockResolvedValueOnce({ no: 12, status: "visible" });
    expect(await run()).toEqual({ status: "visible" });
    expect(mocks.updateTag).toHaveBeenCalledWith("galerija");
    mocks.publishToGallery.mockResolvedValueOnce({ no: 12, status: "hidden" });
    expect(await run()).toEqual({ status: "hidden" });
    mocks.publishToGallery.mockResolvedValueOnce(null);
    expect(await run()).toEqual({ status: "invalid" });
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    mocks.publishToGallery.mockRejectedValueOnce(new Error("baza"));
    expect(await run()).toEqual({ status: "failed" });
  });

  it("skrivanje komentara ide s ključem, a tuđi komentar ne prolazi", async () => {
    mocks.hideOwnComment.mockResolvedValueOnce(true);
    expect(await hideCommentAction({ status: "idle" }, form({ kljuc: TOKEN, komentar: "a" }))).toEqual({ status: "done" });
    expect(mocks.hideOwnComment).toHaveBeenCalledWith(TOKEN, "a");
    mocks.hideOwnComment.mockResolvedValueOnce(false);
    expect(await hideCommentAction({ status: "idle" }, form({ kljuc: TOKEN, komentar: "b" }))).toEqual({ status: "failed" });
    expect(mocks.updateTag).toHaveBeenCalledTimes(1);
  });

  it("slika se dobiva samo uz ispravan ključ i nikad se ne sprema u predmemoriju", async () => {
    const get = (kljuc: string) => ownImage(new Request(`http://localhost/pokazi-ljubimca/moja/slika?kljuc=${kljuc}`));
    expect((await get("krivo")).status).toBe(404);
    expect(mocks.ownRow).not.toHaveBeenCalled();
    mocks.ownRow.mockResolvedValueOnce({ data: null });
    expect((await get(TOKEN)).status).toBe(404);
    expect(mocks.download).not.toHaveBeenCalled();
    mocks.ownRow.mockResolvedValueOnce({ data: { storage_path: "mapa" } });
    mocks.download.mockResolvedValueOnce({ data: new Blob(["x"]) });
    const response = await get(TOKEN);
    expect(response.status).toBe(200);
    expect(mocks.download).toHaveBeenCalledWith("mapa/medium.webp");
    expect(response.headers.get("cache-control")).toBe("private, no-store");
  });
});

describe("logika galerije", () => {
  it("kartica drži omjer između 4:5 i 2:1, a srcset stvarne širine", () => {
    expect(cardRatio({ width: 900, height: 2000 })).toBe(0.8);
    expect(cardRatio({ width: 1200, height: 900 })).toBeCloseTo(4 / 3);
    expect(cardRatio({ width: 4000, height: 500 })).toBe(2);
    expect(photoSrcSet({ no: 7, width: 1500, height: 2000 }, ["thumb", "medium", "full"])).toBe(
      "/pokazi-ljubimca/slika/7/thumb 360w, /pokazi-ljubimca/slika/7/medium 900w, /pokazi-ljubimca/slika/7/full 1500w",
    );
    expect(photoSrcSet({ no: 7, width: 300, height: 200 }, ["medium"])).toBe("/pokazi-ljubimca/slika/7/medium 300w");
  });

  it("procjena visine raste s tekstom, a razmak je uračunat", () => {
    const short = estimateSpans({ ratio: 1, name: "Medo", sentence: "Kratko.", extra: 100 });
    const long = estimateSpans({ ratio: 1, name: "Medo", sentence: "a".repeat(200), extra: 100 });
    expect(long.three).toBeGreaterThan(short.three);
    expect(rowSpan(8)).toBe(4);
  });

  it("greške komentara stoje uz svoje polje, obje odjednom", () => {
    expect(commentErrors("Ana", "Lijep pas!")).toEqual({});
    expect(commentErrors("", " ")).toEqual({ author: "author", text: "empty" });
    expect(commentErrors("Ana", "a".repeat(501))).toEqual({ text: "long" });
    expect(commentErrors("Ana", "Vidi www.primjer.com")).toEqual({ text: "blocked" });
    expect(commentErrors("Jebo", "Bok")).toEqual({ author: "blocked" });
    expect(commentErrors("kupi.com", "\u200b")).toEqual({ author: "blocked", text: "empty" });
  });

  it("odgovor koji nije naš vrijedi kao neuspjeh", () => {
    const comment = { id: "a", author: "Ana", text: "Bok", createdAt: "2026-12-27T10:00:00Z" };
    expect(readCommentAnswer({ comment })).toEqual({ comment });
    expect(readCommentAnswer({ error: "rate" })).toEqual({ error: "rate" });
    for (const body of [null, "<html>", {}, { comment: { id: 1 } }, { error: "nepoznato" }]) {
      expect(readCommentAnswer(body)).toEqual({ error: "failed" });
    }
    expect(readCounts({ srce: 1, sapa: 2, zagrljaj: 3 })).toEqual({ srce: 1, sapa: 2, zagrljaj: 3 });
    expect(readCounts({ srce: 1 })).toBeNull();
  });

  it("reakcije se pamte po fotografiji, a neispravan zapis se zanemaruje", () => {
    const marked = withMarked(withMarked({}, 12, "srce", true), 12, "sapa", true);
    expect(marked).toEqual({ 12: ["srce", "sapa"] });
    expect(withMarked(withMarked(marked, 12, "srce", false), 12, "sapa", false)).toEqual({});
    expect(parseMarked(JSON.stringify({ 12: ["srce", "zmaj"], 13: "srce" }))).toEqual({ 12: ["srce"] });
    for (const raw of [null, "", "nije json", "[1]", "null"]) expect(parseMarked(raw)).toEqual({});
    let many = {};
    for (let no = 1; no <= 305; no++) many = withMarked(many, no, "srce", true);
    expect(Object.keys(many)).toHaveLength(300);
    expect(many).not.toHaveProperty("5");
    expect(toggledCounts(PHOTO.reactions, "sapa", false).sapa).toBe(0);
    expect(toggledCounts(PHOTO.reactions, "srce", true).srce).toBe(4);
  });
});
