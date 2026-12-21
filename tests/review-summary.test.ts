import { describe, expect, it } from "vitest";
import { joinList, promoFromQuery, summarizeReview } from "@/app/izradi/[id]/pregled/summary";
import type { MemorialView } from "@/lib/memorial";
import { trackingAllowedPath } from "@/lib/consent";

/**
 * Pregled prije objave: rečenice o spremljenom sadržaju slažu se samo iz onoga što je vlasnik upisao,
 * a kod iz poveznice prima se samo u obliku koji kodovi stvarno imaju.
 */

function view(memorial: Record<string, unknown> = {}, photos = 0): MemorialView {
  return {
    memorial: {
      dedication: null,
      storyMd: null,
      traits: [],
      nicknames: [],
      favoriteToy: null,
      favoriteTreat: null,
      favoritePlace: null,
      funnyHabits: null,
      videoUrl: null,
      ...memorial,
    },
    photos: Array.from({ length: photos }, (_, index) => ({ id: String(index) })),
    timeline: [],
    letters: [],
    guestbook: [],
    gestures: [],
    shareKey: null,
  } as unknown as MemorialView;
}

describe("pregled: što je spremljeno", () => {
  it("nabraja po hrvatski", () => {
    expect(joinList([])).toBe("");
    expect(joinList(["a"])).toBe("a");
    expect(joinList(["a", "b"])).toBe("a i b");
    expect(joinList(["a", "b", "c"])).toBe("a, b i c");
  });

  it("prazan nacrt ne tvrdi ništa i sva su mjesta Memorijala prazna", () => {
    const summary = summarizeReview(view());
    expect(summary.saved).toBe("Zasad je spremljeno samo ime.");
    expect(summary.paidShows).toBeNull();
    expect(summary.empty).toEqual(["story", "character", "gallery", "timeline", "letters"]);
  });

  it("nabraja samo upisano i kaže što pokazuje tek Memorijal", () => {
    const summary = summarizeReview(view({ dedication: "Hvala ti.", storyMd: "Došao je u proljeće.", traits: ["znatiželjan"] }, 2));
    expect(summary.saved).toBe("Spremljeno: 2 fotografije, posveta, priča i karakter i omiljene stvari.");
    expect(summary.paidShows).toBe("Uz Memorijal se vidi i: priča i karakter i omiljene stvari.");
    expect(summary.empty).toEqual(["gallery", "timeline", "letters"]);
  });

  it("jedna fotografija i posveta: besplatni spomen pokazuje sve, pa nema rečenice o Memorijalu", () => {
    const summary = summarizeReview(view({ dedication: "Hvala ti." }, 1));
    expect(summary.saved).toBe("Spremljeno: 1 fotografija i posveta.");
    expect(summary.paidShows).toBeNull();
  });

  it("rečenice ne nose rod", () => {
    const summary = summarizeReview(view({ storyMd: "Priča." }, 5));
    for (const sentence of [summary.saved, summary.freeShows, summary.paidShows ?? ""]) {
      expect(sentence).not.toMatch(/\b(dodao|dodala|spremio|spremila|upisao|upisala)\b/i);
    }
  });
});

describe("pregled: kod iz poveznice", () => {
  it("prima kod u obliku koji kodovi imaju, sve drugo zanemaruje", () => {
    expect(promoFromQuery("trag-abc123")).toBe("TRAG-ABC123");
    expect(promoFromQuery(" TRAG-ABC123 ")).toBe("TRAG-ABC123");
    expect(promoFromQuery(undefined)).toBeNull();
    expect(promoFromQuery(["TRAG-ABC123", "X"])).toBeNull();
    expect(promoFromQuery("<script>")).toBeNull();
    expect(promoFromQuery("A".repeat(41))).toBeNull();
    expect(promoFromQuery("")).toBeNull();
  });

  it("stranica pregleda i prijava nisu praćene, pa kod u adresi ne odlazi analitici", () => {
    expect(trackingAllowedPath("/izradi/00000000-0000-4000-8000-000000000000/pregled?kod=TRAG-ABC123")).toBe(false);
    expect(trackingAllowedPath("/prijava?dalje=%2Fizradi%2Fx%2Fpregled%3Fkod%3DTRAG-ABC123")).toBe(false);
  });
});
