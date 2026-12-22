import { describe, expect, it } from "vitest";
import { changedStoryFields, mergeStoryValues, type StoryValues } from "@/lib/story-values";

/** Obrazac priče šalje samo ono što je korisnik promijenio, da star obrazac ne pregazi noviju priču u bazi. */

const empty: StoryValues = {
  dedication: "",
  story: "",
  nicknames: "",
  traits: "",
  toy: "",
  treat: "",
  place: "",
  habits: "",
  video: "",
};

describe("obrazac priče", () => {
  it("izmjena jednog polja ne šalje priču ni ostala polja", () => {
    expect(changedStoryFields({ ...empty, toy: "loptica" }, empty)).toEqual({ favorite_toy: "loptica" });
    expect(changedStoryFields(empty, empty)).toEqual({});
  });

  it("namjerno brisanje i popisi se šalju", () => {
    const saved = { ...empty, story: "Stara priča.", traits: "nježan" };
    expect(changedStoryFields({ ...saved, story: "", traits: "nježan, tvrdoglav , " }, saved)).toEqual({
      story_md: "",
      traits: ["nježan", "tvrdoglav"],
    });
  });

  it("novo stanje iz baze ulazi u netaknuta polja, a započet unos ostaje", () => {
    const saved = { ...empty, place: "kauč" };
    const typing = { ...saved, toy: "nova loptica" };
    const fromServer = { ...saved, story: "Priča iz pomoćnika.", toy: "stara loptica", place: "vrt" };
    const merged = mergeStoryValues(typing, saved, fromServer);
    expect(merged).toEqual({ ...fromServer, toy: "nova loptica" });
    // Prvo sljedeće spremanje šalje samo korisnikovu izmjenu; priča iz baze ostaje.
    expect(changedStoryFields(merged, fromServer)).toEqual({ favorite_toy: "nova loptica" });
  });
});
