import { describe, expect, it } from "vitest";
import {
  addDays,
  axisTop,
  buildFunnel,
  channelOf,
  comparableSince,
  compare,
  compareSources,
  csvCell,
  csvFile,
  csvRows,
  CSV_METRICS,
  daysBetween,
  daySeries,
  entranceOf,
  groupSources,
  isPaidOrigin,
  measuredDayValue,
  parseStatPeriod,
  rangeTotal,
  readDayCounts,
  readPeriodDetails,
  statWindow,
  summarizeMetric,
  summarizeTrends,
  viewWaves,
  type CsvMetric,
  type MetricSummary,
  type Origin,
  type RawFunnel,
  type RawSource,
} from "@/lib/statistics";
import { changeText, shortDay, summarySentences, weekdayDay } from "@/lib/statistics-text";

/** Statistika za admina: razdoblja, usporedba, sažetak, izvori, lijevak i CSV. Čista logika, bez baze. */

const TODAY = "2026-12-22";
const week = statWindow(TODAY, 7);

/** Odgovor baze: mjera → { dan: broj }. */
function counts(values: Record<string, Record<string, number>>, since: Record<string, unknown> = {}) {
  return readDayCounts({
    rows: Object.entries(values).flatMap(([metric, days]) => Object.entries(days).map(([day, value]) => [day, metric, value])),
    since: { start: "2026-11-26", steps: "2026-12-15", views: {}, ...since },
  } as never);
}

const origin = (values: Partial<Origin>): Origin => ({ iz: null, source: null, medium: null, campaign: null, ...values });

describe("razdoblja", () => {
  it("razdoblje su cijeli dani do jučer, a prethodno je jednako dugo i odmah ispred", () => {
    expect(week).toEqual({
      days: 7,
      today: "2026-12-22",
      current: { from: "2026-12-15", to: "2026-12-21" },
      previous: { from: "2026-12-08", to: "2026-12-14" },
    });
    for (const days of [7, 30, 90] as const) {
      const window = statWindow(TODAY, days);
      expect(daysBetween(window.current.from, window.current.to)).toHaveLength(days);
      expect(daysBetween(window.previous.from, window.previous.to)).toHaveLength(days);
      expect(addDays(window.previous.to, 1)).toBe(window.current.from);
    }
  });

  it("dani se ne preskaču ni ne ponavljaju oko promjene sata, kraja godine i prijestupnog dana", () => {
    expect(daysBetween("2026-10-24", "2026-10-26")).toEqual(["2026-10-24", "2026-10-25", "2026-10-26"]);
    expect(daysBetween("2027-03-27", "2027-03-29")).toEqual(["2027-03-27", "2027-03-28", "2027-03-29"]);
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2028-03-01", -1)).toBe("2028-02-29");
  });

  it("nepoznato razdoblje iz adrese je zadano", () => {
    expect([parseStatPeriod("30"), parseStatPeriod("90"), parseStatPeriod("365"), parseStatPeriod("")]).toEqual([30, 90, 7, 7]);
  });
});

describe("usporedba", () => {
  it("male brojke dobivaju razliku u komadima, a postotak tek uz prethodnih 20", () => {
    expect(compare(8, 4, "2026-01-01", "2026-12-08")).toEqual({ kind: "change", previous: 4, diff: 4, percent: null });
    expect(compare(30, 19, "2026-01-01", "2026-12-08")).toMatchObject({ percent: null });
    expect(compare(30, 20, "2026-01-01", "2026-12-08")).toMatchObject({ diff: 10, percent: 50 });
    expect(changeText("started", compare(8, 4, "2026-01-01", "2026-12-08"))).toEqual({ tone: "up", label: "+4", before: "prije 4" });
    expect(changeText("started", compare(30, 20, "2026-01-01", "2026-12-08")).label).toBe("+50 %");
    expect(changeText("started", compare(10, 20, "2026-01-01", "2026-12-08"))).toEqual({ tone: "down", label: "−50 %", before: "prije 20" });
    expect(changeText("started", compare(3, 3, "2026-01-01", "2026-12-08"))).toEqual({ tone: "same", label: "jednako", before: "prije 3" });
    // Razlika koja se zaokruži na 0 % piše se u komadima.
    expect(changeText("views", compare(1001, 1000, "2026-01-01", "2026-12-08")).label).toBe("+1");
  });

  it("prethodno razdoblje koje nije cijelo izmjereno ne uspoređuje se", () => {
    const partly = compare(40, 25, "2026-12-10", "2026-12-08");
    expect(partly).toEqual({ kind: "since", day: "2026-12-10" });
    expect(changeText("views:/izradi", partly)).toEqual({ tone: "none", label: "mjeri se od 10.\u00a012.\u00a02026.", before: null });
    // Prvi dan mjerenja je nepotpun, pa prethodno razdoblje mora početi tek nakon njega.
    expect(compare(40, 25, "2026-12-08", "2026-12-08").kind).toBe("since");
    expect(compare(40, 25, "2026-12-07", "2026-12-08").kind).toBe("change");
    expect(changeText("views:/vodic", compare(0, 0, null, "2026-12-08")).label).toBe("još nema podataka");
    // Zbroj otvorenja ima brojku i ranije, pa ne smije pisati da se mjeri tek otad.
    expect(changeText("views", partly).label).toBe("sve se stranice broje tek od 10.\u00a012.\u00a02026., prije toga samo neke");
  });

  it("prihod dobiva postotak prema broju narudžbi, ne prema iznosu", () => {
    const data = counts({
      orders: { "2026-12-09": 1, "2026-12-16": 2 },
      revenue: { "2026-12-09": 2900, "2026-12-16": 5800 },
    });
    const revenue = summarizeMetric(data, week, "revenue");
    expect(revenue.value).toBe(5800);
    expect(revenue.comparison).toEqual({ kind: "change", previous: 2900, diff: 2900, percent: null });
    expect(changeText("revenue", revenue.comparison).label.replace(/\s/g, " ")).toBe("+29,00 €");
  });

  it("današnji dan nije u zbroju, nego zasebno", () => {
    const data = counts({ started: { "2026-12-14": 2, "2026-12-15": 3, "2026-12-21": 4, "2026-12-22": 9 } });
    expect(summarizeMetric(data, week, "started")).toMatchObject({ value: 7, today: 9, comparison: { previous: 2, diff: 5 } });
  });
});

describe("početak mjerenja", () => {
  const views = { "/izradi": "2026-12-15", "/livada": "2026-12-16", "/": "2026-12-22", "/cjenik": "2026-12-22" };
  const data = counts(
    { "views:/izradi": { "2026-12-15": 5, "2026-12-20": 7 }, "views:/": { "2026-12-22": 11 } },
    { views },
  );

  it("stranica koja je prvih dana bila neotvorena ima početak svoje skupine, a ne svoj prvi posjet", () => {
    expect(measuredDayValue(data, "views:/livada", "2026-12-15")).toBe(0);
    expect(measuredDayValue(data, "views:/livada", "2026-12-14")).toBeNull();
    expect(measuredDayValue(data, "views:/popust", "2026-12-22")).toBe(0);
    expect(measuredDayValue(data, "views:/popust", "2026-12-21")).toBeNull();
    expect(measuredDayValue(data, "views:/vodic", "2026-12-22")).toBeNull();
  });

  it("zbroj otvorenja nije usporediv dok se ne broje sve stranice u oba razdoblja", () => {
    expect(comparableSince(data, "views")).toBeNull();
    const all = counts({}, { views: { ...views, "/spomen": "2026-12-23", "/pokazi-ljubimca": "2026-12-26", "/pokazi-ljubimca/objavi": "2026-12-27" } });
    expect(comparableSince(all, "views")).toBe("2026-12-27");
    // Zbroj se ipak prikazuje, od prve izmjerene stranice.
    expect(summarizeMetric(data, week, "views")).toMatchObject({ value: 12, today: 11, comparison: { kind: "since" } });
  });

  it("stranica koja se broji tek od danas nema brojku razdoblja, samo današnju", () => {
    expect(summarizeMetric(data, week, "views:/")).toMatchObject({ value: null, today: 11, comparison: { kind: "since", day: "2026-12-22" } });
  });

  it("graf razlikuje nulu od dana bez mjerenja, i na kraju ima današnji dan", () => {
    const series = daySeries(data, statWindow(TODAY, 30), "views");
    expect(series.points).toHaveLength(31);
    expect(series.points.at(-1)).toEqual({ day: "2026-12-22", value: 11 });
    expect(series.points.find((point) => point.day === "2026-12-14")?.value).toBeNull();
    expect(series.points.find((point) => point.day === "2026-12-16")?.value).toBe(0);
    expect(series.waves).toEqual(["2026-12-22"]);
    // Skupine koje su se počele brojiti istog dana su jedna, da se ista napomena ne ponavlja.
    const sameDay = counts({}, { views: { ...views, "/spomen": "2026-12-22" } });
    expect(viewWaves(sameDay).map((wave) => [wave.start, wave.pages.length])).toEqual([["2026-12-15", 2], ["2026-12-22", 8], [null, 2]]);
    expect(daySeries(data, week, "started").waves).toEqual([]);
  });

  it("os ima zaokružen vrh koji nije manji od najveće vrijednosti", () => {
    expect([0, 1, 2, 3, 7, 11, 40, 41, 100, 999].map(axisTop)).toEqual([1, 1, 2, 3, 8, 15, 40, 50, 100, 1000]);
  });
});

describe("neispravan odgovor baze", () => {
  it("ne ruši stranicu i ne izmišlja brojke", () => {
    for (const value of [null, undefined, "x", 5, [], { rows: "x", since: 3 }, { rows: [["ne-dan", "started", 5], [TODAY], 7] }]) {
      const data = readDayCounts(value as never);
      expect(rangeTotal(data, "started", week.current)).toBe(0);
      expect(summarizeMetric(data, week, "started").comparison).toEqual({ kind: "since", day: null });
      expect(readPeriodDetails(value as never)).toMatchObject({ sources: [], funnel: [], articles: [], funnelFrom: null });
    }
  });
});

describe("izvori", () => {
  const raw = (values: Partial<RawSource>): RawSource => ({ ...origin({}), started: 0, published: 0, orders: 0, revenue: 0, ...values });

  it("čitljivi nazivi: Facebook, Instagram, Google, Vodič, alati, Livada i nepoznato", () => {
    const channel = (values: Partial<Origin>) => channelOf(origin(values)).channel;
    expect(["fb", "facebook", "Facebook.com", "l.facebook.com", "meta", "facebook-ads"].map((source) => channel({ source }))).toEqual(Array(6).fill("facebook"));
    expect(["ig", "Instagram"].map((source) => channel({ source }))).toEqual(["instagram", "instagram"]);
    expect(["google", "google-ads"].map((source) => channel({ source }))).toEqual(["google", "google"]);
    expect(channel({ source: "newsletter" })).toBe("email");
    expect(channel({ iz: "kremiranje-psa-cijena" })).toBe("guide");
    expect(channel({ iz: "alat-posveta" })).toBe("tools");
    expect(channel({ iz: "livada" })).toBe("meadow");
    expect(channel({ iz: "livada", source: "livada", medium: "trag" })).toBe("meadow");
    expect(channelOf(origin({ source: "forum.hr" }))).toEqual({ channel: "other", detail: "forum.hr" });
    expect(channel({})).toBe("unknown");
    // S Facebooka na članak pa u izradu: došao je s Facebooka.
    expect(channel({ source: "facebook", iz: "kremiranje-psa-cijena" })).toBe("facebook");
  });

  it("oglas se prepoznaje po oznaci, a obična objava nije oglas", () => {
    expect(["cpc", "paid", "paid_social", "PAID-SOCIAL", "oglas", "ads"].every((medium) => isPaidOrigin(origin({ medium })))).toBe(true);
    expect(isPaidOrigin(origin({ source: "facebook_ads" }))).toBe(true);
    expect(["social", "email", "objava", "trag", null].some((medium) => isPaidOrigin(origin({ source: "facebook", medium })))).toBe(false);
  });

  it("zbraja po izvoru i kampanji, a nepoznato ostaje na popisu, na kraju", () => {
    const rows = groupSources([
      raw({ started: 50, published: 10 }),
      raw({ source: "fb", medium: "cpc", campaign: "sok", started: 3, orders: 1, revenue: 2900 }),
      raw({ source: "facebook", medium: "social", campaign: "savjet", started: 5 }),
      raw({ source: "Facebook", medium: "cpc", campaign: "sok", started: 4, published: 2 }),
      raw({ iz: "livada", source: "livada", campaign: "spomen", started: 9 }),
    ]);
    expect(rows.map((row) => [row.channel, row.started])).toEqual([["facebook", 12], ["meadow", 9], ["unknown", 50]]);
    expect(rows[0].campaigns).toEqual([
      { campaign: "sok", paid: true, started: 7, published: 2, orders: 1, revenue: 2900 },
      { campaign: "savjet", paid: false, started: 5, published: 0, orders: 0, revenue: 0 },
    ]);
    // Oznaka naše vlastite poveznice s Livade nije kampanja.
    expect(rows[1].campaigns[0].campaign).toBeNull();
    expect(rows.reduce((sum, row) => sum + row.started, 0)).toBe(71);
  });

  it("izvor kojeg više nema ostaje s nulama i prijašnjom brojkom", () => {
    const now = [raw({ iz: "livada", started: 2 })];
    const before = [raw({ source: "google", started: 6 }), raw({ iz: "livada", started: 1 })];
    expect(compareSources(now, before).map((row) => [row.channel, row.started, row.previous?.started])).toEqual([
      ["meadow", 2, 1],
      ["google", 0, 6],
    ]);
    expect(compareSources(now, null)[0].previous).toBeNull();
  });
});

describe("lijevak", () => {
  const row = (values: Partial<RawFunnel>): RawFunnel => ({ ...origin({}), started: 0, photo: 0, withPhoto: 0, review: 0, done: 0, ...values });

  it("najveći gubitak traži se od upisa imena dalje, ne kod otvorenja", () => {
    const funnel = buildFunnel("2026-12-16", 200, [
      row({ iz: "livada", source: "facebook", medium: "cpc", started: 8, photo: 6, review: 6, done: 5 }),
      row({ source: "facebook", medium: "cpc", started: 10, photo: 3, review: 3, done: 1 }),
      row({ started: 6, photo: 5, review: 4, done: 2 }),
    ]);
    expect(funnel.stages.map((stage) => stage.count)).toEqual([200, 24, 14, 13, 8]);
    expect(funnel.stages[1].share).toBeCloseTo(0.12);
    expect(funnel.biggestLoss).toEqual({ before: "started", after: "photo", lost: 10, of: 24 });
    // Zadnja vrata: tko je s oglasa stigao na Livadu pa u izradu, ušao je s Livade.
    expect(funnel.entrances.map((item) => [item.entrance, item.started, item.done])).toEqual([["meadow", 8, 5], ["ads", 10, 1], ["other", 6, 2]]);
    expect(funnel.entrances.reduce((sum, item) => sum + item.started, 0)).toBe(24);
    expect(entranceOf(origin({ source: "facebook", medium: "social" }))).toBe("other");
  });

  it("kod premalo spomena gubitak se ne označava, a preskočena fotografija nije gubitak", () => {
    expect(buildFunnel("2026-12-16", 50, [row({ started: 9, photo: 1, review: 1, done: 0 })]).biggestLoss).toBeNull();
    // Samo 3 imaju fotografiju, ali ih je 11 od 12 prošlo taj korak: ljudi zapravo stanu na pregledu.
    const skipped = buildFunnel("2026-12-16", 50, [row({ started: 12, photo: 11, withPhoto: 3, review: 11, done: 6 })]);
    expect(skipped.biggestLoss).toEqual({ before: "review", after: "done", lost: 5, of: 11 });
    expect(skipped.withPhoto).toBe(3);
    // Mala osnova ostaje bez postotka: „1 od 2” je jasnije od „50 %”.
    expect(buildFunnel("2026-12-16", 9, [row({ started: 2, photo: 1, review: 1, done: 1 })]).stages.map(({ of, share }) => [of, share])).toEqual([
      [null, null], [9, null], [2, null], [1, null], [1, null],
    ]);
    expect(buildFunnel("2026-12-16", 0, []).stages.every((stage) => stage.share === null)).toBe(true);
  });
});

describe("sažetak", () => {
  const metric = (name: MetricSummary["metric"], value: number, previous: number | null, since: string | null = null): MetricSummary => ({
    metric: name,
    value,
    today: 0,
    comparison: previous === null ? { kind: "since", day: since } : { kind: "change", previous, diff: value - previous, percent: null },
  });
  const funnel = buildFunnel("2026-12-16", 200, [{ ...origin({}), started: 24, photo: 14, withPhoto: 12, review: 13, done: 8 }]);
  const period = { from: "2026-12-15", ordersFree: 0 };
  const plain = (sentences: string[]) => sentences.map((sentence) => sentence.replace(/\s/g, " "));
  const noOrders = { orders: metric("orders", 0, 0), revenue: metric("revenue", 0, 0) };

  it("kaže što je najjasnije poraslo i palo, gdje ljudi odustaju i koliko je novca", () => {
    const trends = summarizeTrends([metric("started", 24, 8), metric("trails", 5, 30), metric("published", 9, 7), metric("candles", 40, 38)]);
    expect(
      plain(summarySentences({ ...period, trends, funnel, orders: metric("orders", 2, 1), revenue: metric("revenue", 5800, 2900) })),
    ).toEqual([
      "Jasno više nego prije: započeti spomeni, 24 (prije 8). Jasno manje nego prije: cvjetovi na livadi, 5 (prije 30).",
      "Najviše se odustaje odmah nakon upisa imena: 10 od 24 spomena (broji se od 16. 12.).",
      "2 plaćene narudžbe, prihod 58,00 € (prije 1 narudžba i 29,00 €).",
    ]);
    // Narudžba uz kod od 100 % nije uplata, pa se to kaže; bez napomene kad je lijevak od početka razdoblja.
    expect(
      plain(summarySentences({ from: "2026-12-16", ordersFree: 1, trends, funnel, orders: metric("orders", 2, null), revenue: metric("revenue", 2900, null) })).slice(1),
    ).toEqual(["Najviše se odustaje odmah nakon upisa imena: 10 od 24 spomena.", "2 plaćene narudžbe (od toga 1 bez uplate), prihod 29,00 €."]);
    expect(
      plain(summarySentences({ ...period, ordersFree: 1, trends, funnel, orders: metric("orders", 1, 2), revenue: metric("revenue", 0, 2900) }))[2],
    ).toBe("1 narudžba uz kod od 100 %, bez ijedne uplate (prije 2 narudžbe i 29,00 €).");
  });

  it("mala razlika se ne tumači kao rast ni pad", () => {
    // 12 prema 7 i 37 prema 20 znaju se dogoditi slučajno kad se gleda sedam mjera odjednom.
    const trends = summarizeTrends([metric("started", 12, 7), metric("candles", 37, 20)]);
    expect(trends).toEqual({ kind: "no_clear_change", largest: { metric: "candles", current: 37, previous: 20 } });
    expect(summarySentences({ ...period, trends, funnel, ...noOrders })[0]).toBe(
      "Nema jasnog rasta ni pada. Najveća je razlika: zapaljene svijeće, 37 (prije 20), ali to može biti slučajno.",
    );
    const same = summarizeTrends([metric("started", 15, 15)]);
    expect(summarySentences({ ...period, trends: same, funnel, ...noOrders })[0]).toBe("Nema jasnog rasta ni pada.");
  });

  it("premalo podataka i razdoblje bez mjerenja kaže jasno", () => {
    expect(summarizeTrends([metric("started", 6, 1), metric("candles", 0, 0)])).toEqual({ kind: "too_little" });
    const trends = summarizeTrends([metric("started", 40, null, "2026-11-26"), metric("candles", 12, null, "2026-11-26")]);
    expect(trends).toEqual({ kind: "not_measured", since: "2026-11-26" });
    const few = buildFunnel("2026-12-16", 20, [{ ...origin({}), started: 4, photo: 1, withPhoto: 1, review: 1, done: 0 }]);
    expect(plain(summarySentences({ ...period, trends, funnel: few, orders: metric("orders", 0, null), revenue: metric("revenue", 0, null) }))).toEqual([
      "Usporedbe s prethodnim razdobljem još nema, jer se mjeri od 26. 11. 2026.",
      "Gdje ljudi odustaju još se ne vidi, jer je započetih spomena premalo: 4 (broji se od 16. 12.).",
      "Plaćenih narudžbi u ovom razdoblju nema.",
    ]);
    expect(summarySentences({ ...period, trends: { kind: "too_little" }, funnel: buildFunnel(null, 0, []), orders: metric("orders", 0, 3), revenue: metric("revenue", 0, 8700) })).toEqual([
      "Podataka je još premalo da bi se vidjelo ide li bolje ili gore.",
      "Gdje ljudi odustaju još se ne vidi, jer se svi koraci izrade ne bilježe dovoljno dugo.",
      "Plaćenih narudžbi u ovom razdoblju nema (prije: 3 narudžbe).",
    ]);
  });
});

describe("CSV za hrvatski Excel", () => {
  it("tekst koji bi Excel izvršio kao formulu dobiva apostrof, a brojevi ostaju brojevi", () => {
    expect(["=1+1", "+385", "-2", "@SUM(A1)", "\t=1", " =1"].map(csvCell)).toEqual(["'=1+1", "'+385", "'-2", "'@SUM(A1)", "'\t=1", "' =1"]);
    expect(csvCell('=HYPERLINK("x";"y")')).toBe(`"'=HYPERLINK(""x"";""y"")"`);
    expect([csvCell(-5), csvCell(19.5), csvCell(0), csvCell(null)]).toEqual(["-5", "19,5", "0", ""]);
    expect(csvCell("a;b")).toBe('"a;b"');
    expect(csvCell("Vodič")).toBe("Vodič");
  });

  it("datoteka ima BOM, točku-zarez, red po danu i oznaku današnjeg dana", () => {
    const data = counts(
      { started: { "2026-12-15": 3 }, revenue: { "2026-12-15": 2950 }, orders: { "2026-12-15": 1 }, "views:/izradi": { "2026-12-16": 8 } },
      { views: { "/izradi": "2026-12-16" } },
    );
    const metrics = Object.fromEntries(CSV_METRICS.map((name) => [name, name])) as Record<CsvMetric, string>;
    const file = csvFile(csvRows(data, week, { day: "Dan", note: "Napomena", today: "dan još traje", metrics }));
    expect(file.startsWith("\uFEFFDan;views;views:/;")).toBe(true);
    const lines = file.slice(1).trimEnd().split("\r\n");
    expect(lines).toHaveLength(9);
    const cell = (line: number, name: CsvMetric) => lines[line].split(";")[1 + CSV_METRICS.indexOf(name)];
    expect(lines[1].startsWith("2026-12-15;")).toBe(true);
    // Dan prije početka brojanja je prazan, a ne nula.
    expect([cell(1, "views:/izradi"), cell(2, "views:/izradi"), cell(3, "views:/izradi")]).toEqual(["", "8", "0"]);
    expect([cell(1, "started"), cell(1, "revenue"), cell(1, "candles")]).toEqual(["3", "29,5", "0"]);
    expect(lines[7].endsWith(";")).toBe(true);
    expect(lines[8].startsWith("2026-12-22;")).toBe(true);
    expect(lines[8].endsWith(";dan još traje")).toBe(true);
  });
});

describe("prikaz dana", () => {
  it("dan se piše po hrvatski, neovisno o zoni poslužitelja", () => {
    expect([shortDay("2026-12-05"), shortDay("2026-12-05", true), weekdayDay("2026-12-22")]).toEqual(["5.\u00a012.", "5.\u00a012.\u00a02026.", "uto 22.\u00a012."]);
  });
});
