import { describe, expect, it } from "vitest";
import { parseDateParts, parseStoryPatch } from "@/lib/validation";

const FUTURE = { error: "Datum ne može biti u budućnosti." };

describe("datum iz tri polja", () => {
  it("današnji dan u Zagrebu prolazi i odmah iza ponoći, zimi i ljeti", () => {
    // 22. 12. 2026. u 00:30 po Zagrebu, po UTC-u još 21. 12.
    expect(parseDateParts({ day: "22", month: "12", year: "2026" }, new Date("2026-12-21T23:30:00Z"))).toEqual({ date: "2026-12-22", precision: "day" });
    // 2. 7. 2026. u 01:30 po Zagrebu, po UTC-u još 1. 7.
    expect(parseDateParts({ day: "2", month: "7", year: "2026" }, new Date("2026-07-01T23:30:00Z"))).toEqual({ date: "2026-07-02", precision: "day" });
  });

  it("prvi sat Nove godine prima novu godinu", () => {
    const now = new Date("2026-12-31T23:20:00Z");
    expect(parseDateParts({ day: "1", month: "1", year: "2027" }, now)).toEqual({ date: "2027-01-01", precision: "day" });
    expect(parseDateParts({ year: "2027" }, now)).toEqual({ date: "2027-01-01", precision: "year" });
    expect(parseDateParts({ year: "2028" }, now)).toEqual({ error: "Provjeri godinu." });
  });

  it("sutrašnji dan i budući mjesec ne prolaze", () => {
    expect(parseDateParts({ day: "23", month: "12", year: "2026" }, new Date("2026-12-22T22:30:00Z"))).toEqual(FUTURE);
    const march = new Date("2026-03-10T12:00:00Z");
    expect(parseDateParts({ month: "11", year: "2026" }, march)).toEqual(FUTURE);
    expect(parseDateParts({ month: "3", year: "2026" }, march)).toEqual({ date: "2026-03-01", precision: "month" });
  });

  it("nemoguć datum i godina prije 1950. i dalje ne prolaze", () => {
    expect(parseDateParts({ day: "30", month: "2", year: "2026" })).toEqual({ error: "Taj datum ne postoji." });
    expect(parseDateParts({ year: "1949" })).toEqual({ error: "Provjeri godinu." });
    expect(parseDateParts({})).toEqual({ date: null, precision: "day" });
  });
});

describe("drugi korak izrade, polje po polje", () => {
  it("predugačka osobina ne zaustavlja posvetu, a poruka je na hrvatskom", () => {
    const { values, errors } = parseStoryPatch({
      dedication: " Nova posveta ",
      traits: ["miran", "volio je spavati na kauču ispod stare dekice"],
      nicknames: ["Medo", "Medo"],
      favorite_toy: "",
    });
    expect(values).toEqual({ dedication: "Nova posveta", nicknames: ["Medo"], favorite_toy: null });
    expect(errors).toEqual({ traits: "Svaka osobina može imati najviše 40 znakova. Odvoji ih zarezom." });
  });

  it("previše stavki javlja se umjesto da se višak tiho odreže", () => {
    const { values, errors } = parseStoryPatch({ traits: Array.from({ length: 13 }, (_, i) => `osobina ${i}`), nicknames: Array.from({ length: 9 }, (_, i) => `ime ${i}`) });
    expect(values).toEqual({});
    expect(errors).toEqual({ traits: "Može biti najviše 12 osobina.", nicknames: "Može biti najviše 8 nadimaka." });
  });

  it("poveznica na video bez protokola dobiva https, a nepodržana javlja poruku uz polje", () => {
    expect(parseStoryPatch({ video_url: "youtube.com/watch?v=dQw4w9WgXcQ" })).toEqual({ values: { video_url: "https://youtube.com/watch?v=dQw4w9WgXcQ" }, errors: {} });
    expect(parseStoryPatch({ video_url: "" })).toEqual({ values: { video_url: null }, errors: {} });
    const bad = parseStoryPatch({ dedication: "Hvala ti.", video_url: "javascript:alert(1)" });
    expect(bad.values).toEqual({ dedication: "Hvala ti." });
    expect(bad.errors.video_url).toContain("YouTubea");
  });

  it("nepoznata polja se ne prenose, a poslano koje nije objekt ne ruši provjeru", () => {
    expect(parseStoryPatch({ tier: "memorial", status: "published" })).toEqual({ values: {}, errors: {} });
    expect(parseStoryPatch(null)).toEqual({ values: {}, errors: {} });
  });
});
