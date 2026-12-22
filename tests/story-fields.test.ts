import { describe, expect, it } from "vitest";
import { changedStoryFields, storedStoryValues, storyFieldErrors, type StoryValues } from "@/lib/story-values";
import { parseStoryPatch } from "@/lib/validation";

/** Drugi korak izrade: jedno neispravno polje ne zaustavlja ostala, a višak stavki se ne reže tiho. */

const empty: StoryValues = { dedication: "", story: "", nicknames: "", traits: "", toy: "", treat: "", place: "", habits: "", video: "" };

describe("spremanje drugog koraka", () => {
  it("poruka stiže uz pravo polje, a neispravno polje ostaje nespremljeno", () => {
    const values = { ...empty, dedication: "Nova posveta", traits: "miran, volio je spavati na kauču ispod stare dekice" };
    const { values: stored, errors } = parseStoryPatch(changedStoryFields(values, empty));
    expect(stored).toEqual({ dedication: "Nova posveta" });
    const invalid = storyFieldErrors(errors);
    expect(Object.keys(invalid)).toEqual(["traits"]);
    // Osobina i dalje čeka spremanje, posveta više ne.
    expect(changedStoryFields(values, storedStoryValues(values, empty, invalid))).toEqual({ traits: ["miran", "volio je spavati na kauču ispod stare dekice"] });
  });

  it("trinaesta osobina javlja se umjesto da nestane", () => {
    const values = { ...empty, traits: Array.from({ length: 13 }, (_, index) => `o${index}`).join(", ") };
    expect(storyFieldErrors(parseStoryPatch(changedStoryFields(values, empty)).errors)).toEqual({ traits: "Može biti najviše 12 osobina." });
  });
});
