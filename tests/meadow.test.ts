import { describe, expect, it } from "vitest";
import {
  FLOWER_SPACING,
  MEADOW_ZONES,
  POND,
  ZONE_CAPACITY,
  anniversaryDue,
  breedGroupKey,
  breedKey,
  cardPlace,
  checkDedication,
  checkFlowerName,
  claimHref,
  dayPhase,
  flowerPlace,
  flowerPosition,
  freshness,
  groupBreeds,
  homeView,
  isRememberDay,
  meadowBounds,
  memorialStartHref,
  newInLastWeek,
  parseClaimHash,
  pickLabels,
  seasonOf,
  zagrebDay,
  zoneOf,
  type MeadowZone,
} from "@/lib/meadow";
import { todayLine } from "@/lib/meadow-text";
import { meadow } from "@/messages/hr/meadow";

describe("Livada sjećanja", () => {
  it("cvjetovi se ne preklapaju, ni unutar svijeta ni između svjetova, i ostaju unutar granica", () => {
    const counts: Record<MeadowZone, number> = { psi: 9000, macke: 9000, mali: 1500, ptice: 1500, ostali: 1500 };
    const points: Array<{ x: number; y: number; zone: MeadowZone }> = [];
    for (const zone of MEADOW_ZONES) {
      for (let i = 1; i <= counts[zone]; i++) points.push({ ...flowerPosition(zone, i), zone });
    }
    const bounds = meadowBounds(counts);
    const cells = new Map<string, number[]>();
    points.forEach((p, i) => {
      const key = `${Math.floor(p.x / 60)}:${Math.floor(p.y / 60)}`;
      cells.set(key, [...(cells.get(key) ?? []), i]);
    });
    let minDistance = Infinity;
    points.forEach((p, i) => {
      const gx = Math.floor(p.x / 60);
      const gy = Math.floor(p.y / 60);
      for (let dx = -1; dx <= 1; dx++) {
        for (let dy = -1; dy <= 1; dy++) {
          for (const j of cells.get(`${gx + dx}:${gy + dy}`) ?? []) {
            if (j !== i) minDistance = Math.min(minDistance, Math.hypot(p.x - points[j].x, p.y - points[j].y));
          }
        }
      }
      expect(Math.hypot((p.x - POND.x) / POND.rx, (p.y - POND.y) / POND.ry)).toBeGreaterThan(1);
      expect(p.x).toBeGreaterThan(bounds.minX);
      expect(p.x).toBeLessThan(bounds.maxX);
      expect(p.y).toBeGreaterThan(bounds.minY);
      expect(p.y).toBeLessThan(bounds.maxY);
    });
    // Cvijet je promjera 26 jedinica: glave se ne smiju dodirivati.
    expect(minDistance).toBeGreaterThan(24);
    expect(FLOWER_SPACING).toBeGreaterThan(26);
  });

  it("prvih pet tragova svakog svijeta zauzme pet jastučića, pa se oblik otiska vidi odmah", () => {
    for (const zone of MEADOW_ZONES) {
      expect([1, 2, 3, 4, 5].map((n) => flowerPlace(zone, n).pad).sort()).toEqual([0, 1, 2, 3, 4]);
      expect(flowerPlace(zone, ZONE_CAPACITY[zone]).print).toBe(1);
      expect(flowerPlace(zone, ZONE_CAPACITY[zone] + 1).print).toBe(2);
    }
    expect(zoneOf("pas")).toBe("psi");
    expect(zoneOf("macka")).toBe("macke");
    expect(zoneOf("drugo")).toBe("ostali");
  });

  it("doba dana računa se po zagrebačkom vremenu i godišnjem dobu", () => {
    // 27. 11. u 17:30 u Zagrebu (16:30 UTC) sunce je već zašlo; 21. 6. u isto vrijeme je dan.
    expect(dayPhase(new Date("2026-11-27T16:30:00Z"))).toBe("night");
    expect(dayPhase(new Date("2026-06-21T15:30:00Z"))).toBe("day");
    expect(dayPhase(new Date("2026-11-27T11:00:00Z"))).toBe("day");
    expect(dayPhase(new Date("2026-11-27T15:15:00Z"))).toBe("dusk");
  });

  it("posveta: neobavezna, do 80 znakova, bez poveznica i oznaka", () => {
    expect(checkDedication("  ")).toEqual({ ok: true, text: null });
    expect(checkDedication("Hvala za  svaku šetnju uz Savu.")).toEqual({ ok: true, text: "Hvala za svaku šetnju uz Savu." });
    expect(checkDedication("a".repeat(81))).toEqual({ ok: false, reason: "dedicationLong" });
    expect(checkDedication("<b>Medo</b>")).toEqual({ ok: false, reason: "dedicationChars" });
    expect(checkDedication("Posjeti reklama.hr").ok).toBe(false);
    expect(checkDedication("www.nesto").ok).toBe(false);
  });

  it("isti broj uvijek daje isto mjesto", () => {
    expect(flowerPosition("psi", 1284)).toEqual(flowerPosition("psi", 1284));
    expect(flowerPosition("psi", 12)).not.toEqual(flowerPosition("macke", 12));
  });

  it("ime: prihvaća hrvatska slova, odbija prazno, predugo, znakove i psovke", () => {
    expect(checkFlowerName("  Žućko  ")).toEqual({ ok: true, name: "Žućko" });
    expect(checkFlowerName("Gospodin Đuro")).toEqual({ ok: true, name: "Gospodin Đuro" });
    expect(checkFlowerName("")).toEqual({ ok: false, reason: "empty" });
    expect(checkFlowerName("a".repeat(31))).toEqual({ ok: false, reason: "long" });
    expect(checkFlowerName("Rex <script>")).toEqual({ ok: false, reason: "chars" });
    expect(checkFlowerName("www.reklama.hr").ok).toBe(false);
    expect(checkFlowerName("Kurac")).toEqual({ ok: false, reason: "blocked" });
  });

  it("obične riječi koje u sebi nose zabranjeni niz prolaze, a psovka usred riječi i dalje ne", () => {
    for (const text of [
      "Uporno si nas čekao pred vratima.",
      "Hvala ti na upornosti i ljubavi.",
      "Najviše je volio topli hljeb.",
      "Otporna, naporna i samo naša.",
      "Olimpička prvakinja u spavanju.",
    ]) {
      expect(checkDedication(text), text).toEqual({ ok: true, text });
    }
    expect(checkFlowerName("Hljebko")).toEqual({ ok: true, name: "Hljebko" });
    for (const text of ["zajebao", "Uporno porno", "hljeb i jeb"]) {
      expect(checkDedication(text), text).toEqual({ ok: false, reason: "dedicationBlocked" });
      expect(checkFlowerName(text), text).toEqual({ ok: false, reason: "blocked" });
    }
  });
});

describe("Livada sjećanja: poveznice, početni pogled i tjedni broj", () => {
  it("ime ljubimca putuje samo iza znaka #, nikad u upitu adrese", () => {
    const href = memorialStartHref("Žućko Đuro", "macka");
    const [before, hash] = href.split("#");
    expect(before).toBe("/izradi?iz=livada&utm_source=livada&utm_medium=trag&utm_campaign=spomen");
    expect(decodeURIComponent(before)).not.toContain("Žućko");
    const params = new URLSearchParams(hash);
    expect(params.get("ime")).toBe("Žućko Đuro");
    expect(params.get("vrsta")).toBe("macka");
    expect(params.get("izvor")).toBe("livada");

    expect(claimHref()).toBe("/livada#trag");
    const claim = claimHref("  Medo & Luna ");
    expect(claim.split("#")[0]).toBe("/livada");
    expect(parseClaimHash(`#${claim.split("#")[1]}`)).toEqual({ name: "Medo & Luna" });
  });

  it("obrazac se otvara samo na #trag ili #ime, a ime se skraćuje na 30 znakova", () => {
    expect(parseClaimHash("")).toBeNull();
    expect(parseClaimHash("#spomeni-title")).toBeNull();
    expect(parseClaimHash("#trag")).toEqual({ name: "" });
    expect(parseClaimHash("#ime=Rex")).toEqual({ name: "Rex" });
    expect(parseClaimHash("#trag&ime=%C5%A0apica%20%20mala")).toEqual({ name: "Šapica mala" });
    expect(parseClaimHash(`#trag&ime=${"a".repeat(80)}`)?.name).toHaveLength(30);
    // Ime iz poveznice prolazi istu provjeru kao upisano: obrazac ga ne prihvaća naslijepo.
    expect(checkFlowerName(parseClaimHash("#ime=%3Cscript%3E")?.name ?? "").ok).toBe(false);
  });

  it("tjedni broj broji zadnjih sedam dana po zagrebačkom kalendaru", () => {
    // 21. 12. 2026. u 23:30 UTC u Zagrebu je već 22. 12.
    const now = new Date("2026-12-21T23:30:00Z");
    expect(newInLastWeek(["2026-12-22", "2026-12-16", "2026-12-15", "2026-11-01", "2026-12-23"], now)).toBe(2);
    expect(newInLastWeek([], now)).toBe(0);
  });

  it("početni pogled staje ondje gdje je najviše cvjetova na okupu, dovoljno blizu za imena", () => {
    expect(homeView([], 360, 400)).toBeNull();
    expect(homeView([{ x: 1, y: 1 }], 0, 0)).toBeNull();
    const cluster = Array.from({ length: 12 }, (_, i) => ({ x: 5000 + (i % 4) * 34, y: -3000 + Math.floor(i / 4) * 34 }));
    const scattered = [
      { x: 0, y: 0 },
      { x: 900, y: 900 },
      { x: -2000, y: 400 },
    ];
    const view = homeView([...scattered, ...cluster], 360, 400);
    expect(view).not.toBeNull();
    expect(view!.scale).toBeGreaterThanOrEqual(1.2);
    expect(Math.abs(view!.x - 5051)).toBeLessThan(40);
    expect(Math.abs(view!.y + 2966)).toBeLessThan(40);
  });
});

describe("Livada sjećanja: danas i jučer, dan sjećanja, redak dana i pasmine", () => {
  it("oznaka „danas” i „jučer” računa se po zagrebačkom kalendaru", () => {
    // 21. 12. u 23:30 UTC u Zagrebu je već 22. 12.; ljeti je pomak dva sata.
    expect(zagrebDay(new Date("2026-12-21T23:30:00Z"))).toBe("2026-12-22");
    expect(zagrebDay(new Date("2026-12-21T22:30:00Z"))).toBe("2026-12-21");
    expect(zagrebDay(new Date("2026-07-01T22:30:00Z"))).toBe("2026-07-02");
    expect(freshness("2026-12-22", "2026-12-22")).toBe(1);
    expect(freshness("2026-12-21", "2026-12-22")).toBe(2);
    expect(freshness("2026-12-20", "2026-12-22")).toBe(0);
    // Preko granice mjeseca i godine, i dan u budućnosti nije „danas”.
    expect(freshness("2026-12-31", "2027-01-01")).toBe(2);
    expect(freshness("2027-02-28", "2027-03-01")).toBe(2);
    expect(freshness("2026-12-23", "2026-12-22")).toBe(0);
  });

  it("godišnji podsjetnik stiže na dan sjećanja ako je upisan, inače na godišnjicu mjesta", () => {
    const placed = { placedAt: "2026-12-22T10:00:00Z", rememberMonth: null, rememberDay: null, lastYear: null };
    expect(anniversaryDue(placed, new Date("2027-12-22T07:00:00Z"))).toEqual({ kind: "placed", years: 1 });
    expect(anniversaryDue(placed, new Date("2029-12-22T07:00:00Z"))).toEqual({ kind: "placed", years: 3 });
    expect(anniversaryDue(placed, new Date("2027-12-21T07:00:00Z"))).toBeNull();
    // Iste godine i isti dan kad je trag ostavljen ne šalje se ništa; u jednoj godini nikad dvaput.
    expect(anniversaryDue(placed, new Date("2026-12-22T12:00:00Z"))).toBeNull();
    expect(anniversaryDue({ ...placed, lastYear: 2027 }, new Date("2027-12-22T07:00:00Z"))).toBeNull();

    const remembered = { ...placed, rememberMonth: 3, rememberDay: 5 };
    // Uz upisan dan godišnjica mjesta više ne vrijedi; prvi put stiže već sljedećeg 5. ožujka.
    expect(anniversaryDue(remembered, new Date("2027-12-22T07:00:00Z"))).toBeNull();
    expect(anniversaryDue(remembered, new Date("2027-03-05T07:00:00Z"))).toEqual({ kind: "day" });
    expect(anniversaryDue(remembered, new Date("2027-03-04T07:00:00Z"))).toBeNull();
    expect(anniversaryDue({ ...remembered, lastYear: 2027 }, new Date("2027-03-05T07:00:00Z"))).toBeNull();
    expect(anniversaryDue({ ...remembered, lastYear: 2027 }, new Date("2028-03-05T07:00:00Z"))).toEqual({ kind: "day" });
    // Dan sjećanja jednak danu ostavljanja: ne šalje se isti dan, nego tek dogodine.
    const sameDay = { ...placed, rememberMonth: 12, rememberDay: 22 };
    expect(anniversaryDue(sameDay, new Date("2026-12-22T15:00:00Z"))).toBeNull();
    expect(anniversaryDue(sameDay, new Date("2027-12-22T07:00:00Z"))).toEqual({ kind: "day" });
    // 29. veljače se u običnoj godini šalje 28., u prijestupnoj 29.
    const leapDay = { ...placed, rememberMonth: 2, rememberDay: 29 };
    expect(anniversaryDue(leapDay, new Date("2027-02-28T07:00:00Z"))).toEqual({ kind: "day" });
    expect(anniversaryDue(leapDay, new Date("2028-02-28T07:00:00Z"))).toBeNull();
    expect(anniversaryDue(leapDay, new Date("2028-02-29T07:00:00Z"))).toEqual({ kind: "day" });

    expect(isRememberDay(2, 29)).toBe(true);
    expect(isRememberDay(2, 30)).toBe(false);
    expect(isRememberDay(4, 31)).toBe(false);
    expect(isRememberDay(12, 31)).toBe(true);
    expect(isRememberDay(0, 1)).toBe(false);
    expect(isRememberDay("3", 5)).toBe(false);
    expect(isRememberDay(3.5, 5)).toBe(false);
  });

  it("redak „Danas na livadi” postoji za svako godišnje doba i doba dana, bez prodaje", () => {
    const lines = Object.values(meadow.today.lines).flatMap((season) => Object.values(season));
    expect(lines).toHaveLength(16);
    expect(new Set(lines).size).toBe(16);
    for (const line of lines) {
      expect(line).not.toMatch(/memorijal|spomen|cijen|€|kupi/i);
    }
    // Zimsko podne i ljetna noć u Zagrebu.
    expect(seasonOf(new Date("2026-12-22T11:00:00Z"))).toBe("zima");
    expect(todayLine(new Date("2026-12-22T11:00:00Z"))).toBe(meadow.today.lines.zima.day);
    expect(todayLine(new Date("2026-07-10T23:30:00Z"))).toBe(meadow.today.lines.ljeto.night);
  });

  it("ista pasmina pisana na više načina u filtru je jedna stavka, a zapisi se čuvaju", () => {
    expect(breedKey("  Mješanac ")).toBe("mjesanac");
    expect(breedKey("zlatni-retriver")).toBe(breedKey("Zlatni  Retriver"));
    expect(breedGroupKey("Križanac")).toBe("mjesanac");
    const groups = groupBreeds(["mješanac", "labrador", "mjesanac", "mix", "mješanka", "križanac", "zlatni retriver", "zlatni-retriver", "", "labrador"]);
    expect(groups.map((group) => group.key)).toEqual(["mjesanac", "labrador", "zlatni retriver"]);
    // Naziv je prvi (najčešći) zapis; svi izvorni zapisi ostaju za traženje spomena.
    expect(groups[0]).toEqual({ key: "mjesanac", label: "mješanac", variants: ["mješanac", "mjesanac", "mix", "mješanka", "križanac"] });
    expect(groups[1].variants).toEqual(["labrador"]);
    expect(groups[2].variants).toEqual(["zlatni retriver", "zlatni-retriver"]);
    // Različite pasmine se ne spajaju.
    expect(groupBreeds(["njemački ovčar", "belgijski ovčar"])).toHaveLength(2);
  });
});

describe("Livada sjećanja: imena cvjetova i kartica", () => {
  it("imena se ne prekrivaju, a odabrani i vlastiti cvijet ime imaju uvijek", () => {
    const height = 14;
    // Stvarni raspored prvih 300 pasa pri početnom mjerilu 1,3; ime je široko 60 px, više od razmaka cvjetova.
    const labels = Array.from({ length: 300 }, (_, index) => {
      const { x, y } = flowerPosition("psi", index + 1);
      return { number: index + 1, x: x * 1.3, y: y * 1.3, half: 30, rank: index === 150 ? 0 : index === 151 ? 1 : 2 };
    });
    const shown = pickLabels(labels, height);
    expect(shown.length).toBeGreaterThan(80);
    expect(shown.length).toBeLessThan(300);
    expect(shown.slice(0, 2).map((label) => label.number)).toEqual([151, 152]);
    const others = shown.slice(2);
    for (const a of others) {
      const covered = shown.filter((b) => b !== a && Math.abs(a.x - b.x) < 60 && Math.abs(a.y - b.y) < height);
      expect(covered.map((b) => b.number), `ime ${a.number}`).toEqual([]);
    }
  });

  it("kartica cijela stane u platno i ne prekriva cvijet ni ime kad ima mjesta sa strane", () => {
    const sizes = [
      { w: 1100, h: 455, cardH: 431 },
      { w: 1100, h: 620, cardH: 530 },
      { w: 1100, h: 620, cardH: 300 },
      { w: 780, h: 273, cardH: 249 },
      { w: 1920, h: 1080, cardH: 530 },
    ];
    for (const { w, h, cardH } of sizes) {
      for (const x of [20, w * 0.3, w / 2, w * 0.9]) {
        for (const y of [60, h / 2, h - 80]) {
          const { left, top } = cardPlace({ x, y, head: 75, label: 40, cardW: 300, cardH, w, h });
          const where = JSON.stringify({ w, h, cardH, x, y, left, top });
          expect(top, where).toBeGreaterThanOrEqual(12);
          expect(top + cardH, where).toBeLessThanOrEqual(h - 12);
          expect(left, where).toBeGreaterThanOrEqual(12);
          expect(left + 300, where).toBeLessThanOrEqual(w - 12);
          const clear = left >= x + 40 || left + 300 <= x - 40 || top + cardH <= y - 75;
          expect(clear, where).toBe(true);
        }
      }
    }
    // Pretraga i filtri pri vrhu ostaju slobodni kad kartica stane ispod njih.
    expect(cardPlace({ x: 500, y: 90, head: 75, label: 40, cardW: 300, cardH: 300, w: 1100, h: 620 }).top).toBeGreaterThanOrEqual(64);
  });
});
