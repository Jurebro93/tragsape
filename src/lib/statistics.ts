import type { CountedPage } from "@/lib/counted-pages";

/**
 * Statistika za admina: razdoblja, usporedba, lijevak, izvori i sažetak. Čista logika, bez I/O i bez
 * tekstova sučelja (oni su u `src/messages/hr/admin-statistics.ts`).
 *
 * Razdoblje su zadnjih N CIJELIH dana, do uključivo jučer, i uspoređuje se s N dana prije toga. Današnji
 * dan još traje, pa bi usporedba s njim uvijek izgledala lošije nego što jest; prikazuje se zasebno.
 */

/** Kalendarski dan u Zagrebu, YYYY-MM-DD. Dva takva zapisa uspoređuju se kao tekst. */
export type Day = string;

export const STAT_PERIODS = [7, 30, 90] as const;
export type StatPeriod = (typeof STAT_PERIODS)[number];
export const DEFAULT_STAT_PERIOD: StatPeriod = 7;

export function parseStatPeriod(value: string): StatPeriod {
  return STAT_PERIODS.find((period) => String(period) === value) ?? DEFAULT_STAT_PERIOD;
}

/** Pomak kalendarskog dana. Računa se bez sata, pa promjena ljetnog i zimskog vremena ne smeta. */
export function addDays(day: Day, count: number): Day {
  const [year, month, date] = day.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, date + count)).toISOString().slice(0, 10);
}

/** Svi dani od `from` do uključivo `to`. */
export function daysBetween(from: Day, to: Day): Day[] {
  const days: Day[] = [];
  for (let day = from; day <= to; day = addDays(day, 1)) {
    days.push(day);
  }
  return days;
}

export type Range = { from: Day; to: Day };
export type StatWindow = { days: StatPeriod; today: Day; current: Range; previous: Range };

export function statWindow(today: Day, days: StatPeriod): StatWindow {
  const from = addDays(today, -days);
  return {
    days,
    today,
    current: { from, to: addDays(today, -1) },
    previous: { from: addDays(from, -days), to: addDays(from, -1) },
  };
}

// ---------------------------------------------------------------------------------------------
// Odgovor funkcije `admin_statistics_days`
// ---------------------------------------------------------------------------------------------

type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export const DAY_METRICS = [
  "started",
  "published",
  "trails",
  "emails",
  "newsletter",
  "unsubscribed",
  "candles",
  "candle_visitors",
  "messages",
  "orders",
  "orders_free",
  "revenue",
  "refunds",
  "refund_cents",
] as const;
export type DayMetric = (typeof DAY_METRICS)[number];
/** `views` je zbroj svih stranica koje se broje. */
export type Metric = DayMetric | "views" | `views:${CountedPage}`;

export type DayCounts = {
  /** dan → mjera → broj; dan ili mjera bez zapisa je nula. */
  byDay: ReadonlyMap<Day, ReadonlyMap<string, number>>;
  since: { start: Day | null; steps: Day | null; views: Readonly<Record<string, Day>> };
};

function record(value: Json | undefined): Record<string, Json | undefined> {
  return value && typeof value === "object" && !Array.isArray(value) ? value : {};
}

function dayOrNull(value: Json | undefined): Day | null {
  return typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : null;
}

function amount(value: Json | undefined): number {
  const number = typeof value === "number" ? value : typeof value === "string" ? Number(value) : NaN;
  return Number.isFinite(number) && number > 0 ? Math.round(number) : 0;
}

function text(value: Json | undefined): string | null {
  return typeof value === "string" && value.trim() !== "" ? value.trim() : null;
}

export function readDayCounts(data: Json | undefined): DayCounts {
  const root = record(data);
  const byDay = new Map<Day, Map<string, number>>();
  for (const row of Array.isArray(root.rows) ? root.rows : []) {
    if (!Array.isArray(row)) {
      continue;
    }
    const day = dayOrNull(row[0]);
    const metric = text(row[1]);
    if (day && metric) {
      const counts = byDay.get(day) ?? new Map<string, number>();
      counts.set(metric, (counts.get(metric) ?? 0) + amount(row[2]));
      byDay.set(day, counts);
    }
  }
  const since = record(root.since);
  const views: Record<string, Day> = {};
  for (const [page, value] of Object.entries(record(since.views))) {
    const day = dayOrNull(value);
    if (day) {
      views[page] = day;
    }
  }
  return { byDay, since: { start: dayOrNull(since.start), steps: dayOrNull(since.steps), views } };
}

// ---------------------------------------------------------------------------------------------
// Početak mjerenja
// ---------------------------------------------------------------------------------------------

/**
 * Stranice čije je brojanje počelo istodobno. Početak skupine je prvi zapis bilo koje stranice iz nje:
 * stranica koju prvih dana nitko nije otvorio ima izmjerenu nulu, a ne „nije mjereno”.
 */
export const PAGE_WAVES: readonly (readonly CountedPage[])[] = [
  ["/izradi", "/livada"],
  ["/", "/cjenik", "/primjer", "/poklon", "/popust"],
  ["/vodic", "/imenik", "/spomen"],
  ["/pokazi-ljubimca"],
  ["/pokazi-ljubimca/objavi"],
];

/** Prvi dan (obično nepotpun) od kojeg se skupina stranica broji, ili null ako se još ne broji. */
function waveStart(counts: DayCounts, wave: readonly CountedPage[]): Day | null {
  const days = wave.map((page) => counts.since.views[page]).filter((day): day is Day => Boolean(day));
  return days.length > 0 ? days.reduce((first, day) => (day < first ? day : first)) : null;
}

/** Dani na koje je počelo brojanje stranica, s tim stranicama; skupine s istim danom su spojene. */
export function viewWaves(counts: DayCounts): Array<{ start: Day | null; pages: readonly CountedPage[] }> {
  const waves: Array<{ start: Day | null; pages: readonly CountedPage[] }> = [];
  for (const pages of PAGE_WAVES) {
    const start = waveStart(counts, pages);
    const same = waves.find((wave) => wave.start === start);
    if (same) {
      same.pages = [...same.pages, ...pages];
    } else {
      waves.push({ start, pages });
    }
  }
  return waves;
}

/** Prvi dan od kojeg za mjeru uopće postoji podatak. */
export function measuredSince(counts: DayCounts, metric: Metric): Day | null {
  if (metric === "views") {
    const starts = viewWaves(counts).map((wave) => wave.start).filter((day): day is Day => day !== null);
    return starts.length > 0 ? starts.reduce((first, day) => (day < first ? day : first)) : null;
  }
  if (metric.startsWith("views:")) {
    const page = metric.slice("views:".length) as CountedPage;
    const wave = PAGE_WAVES.find((pages) => pages.includes(page));
    return wave ? waveStart(counts, wave) : null;
  }
  return counts.since.start;
}

/**
 * Prvi dan od kojeg je mjera usporediva. Za zbroj otvorenja to je početak zadnje dodane skupine: dok se
 * u starijem razdoblju nisu brojile sve stranice, zbroj bi „rastao” samo zato što se broji više toga.
 */
export function comparableSince(counts: DayCounts, metric: Metric): Day | null {
  if (metric !== "views") {
    return measuredSince(counts, metric);
  }
  const starts = viewWaves(counts).map((wave) => wave.start);
  return starts.some((start) => start === null)
    ? null
    : (starts as Day[]).reduce((last, day) => (day > last ? day : last));
}

// ---------------------------------------------------------------------------------------------
// Zbrojevi i usporedba
// ---------------------------------------------------------------------------------------------

export function dayValue(counts: DayCounts, metric: Metric, day: Day): number {
  const values = counts.byDay.get(day);
  if (!values) {
    return 0;
  }
  if (metric === "views") {
    return [...values].reduce((sum, [key, value]) => (key.startsWith("views:") ? sum + value : sum), 0);
  }
  return values.get(metric) ?? 0;
}

/** Vrijednost dana, ili null ako se mjera tog dana još nije bilježila. */
export function measuredDayValue(counts: DayCounts, metric: Metric, day: Day): number | null {
  const since = measuredSince(counts, metric);
  return since === null || day < since ? null : dayValue(counts, metric, day);
}

export function rangeTotal(counts: DayCounts, metric: Metric, range: Range): number {
  return daysBetween(range.from, range.to).reduce((sum, day) => sum + dayValue(counts, metric, day), 0);
}

/** Postotak se prikazuje tek kad je prethodna vrijednost barem ovolika; ispod toga razlika u komadima. */
export const PERCENT_MIN_BASE = 20;

export type Comparison =
  | { kind: "change"; previous: number; diff: number; percent: number | null }
  /** Prethodno razdoblje nije cijelo izmjereno: usporedbe nema. `null` znači da se još ne mjeri. */
  | { kind: "since"; day: Day | null };

/**
 * Usporedba s prethodnim razdobljem. Prvi dan mjerenja je nepotpun (brojač se uključi usred dana), pa
 * prethodno razdoblje mora početi nakon njega. `base` je broj po kojem se odlučuje o postotku (za prihod
 * broj narudžbi, jer postotak na dvije uplate ne govori ništa).
 */
export function compare(current: number, previous: number, since: Day | null, previousFrom: Day, base = previous): Comparison {
  if (since === null || since >= previousFrom) {
    return { kind: "since", day: since };
  }
  const diff = current - previous;
  return {
    kind: "change",
    previous,
    diff,
    percent: base >= PERCENT_MIN_BASE && previous > 0 ? Math.round((diff / previous) * 100) : null,
  };
}

export type MetricSummary = {
  metric: Metric;
  /** Zbroj cijelih dana razdoblja; null ako se u razdoblju ništa nije mjerilo. */
  value: number | null;
  /** Danas dosad; null ako se mjera danas još ne bilježi. */
  today: number | null;
  comparison: Comparison;
};

export function summarizeMetric(counts: DayCounts, window: StatWindow, metric: Metric): MetricSummary {
  const measured = measuredSince(counts, metric);
  const current = rangeTotal(counts, metric, window.current);
  const previous = rangeTotal(counts, metric, window.previous);
  const base = metric === "revenue" ? rangeTotal(counts, "orders", window.previous) : previous;
  return {
    metric,
    value: measured === null || measured > window.current.to ? null : current,
    today: measuredDayValue(counts, metric, window.today),
    comparison: compare(current, previous, comparableSince(counts, metric), window.previous.from, base),
  };
}

// ---------------------------------------------------------------------------------------------
// Kretanje po danima
// ---------------------------------------------------------------------------------------------

export const CHART_METRICS = ["views", "started", "published", "trails", "candles"] as const;
export type ChartMetric = (typeof CHART_METRICS)[number];

export type DayPoint = { day: Day; value: number | null };
export type DaySeries = {
  metric: ChartMetric;
  /** Cijeli dani razdoblja i na kraju današnji, koji još traje. */
  points: DayPoint[];
  max: number;
  /** Dani unutar razdoblja na koje je počelo brojanje dodatnih stranica (samo za otvorenja). */
  waves: Day[];
};

/** Zaokružen vrh osi, uvijek cijeli broj, tik iznad najveće vrijednosti da stupci ne budu sitni. */
export function axisTop(max: number): number {
  if (max <= 1) {
    return 1;
  }
  const power = 10 ** Math.floor(Math.log10(max));
  const step = [1, 1.5, 2, 3, 4, 5, 6, 8, 10].find((candidate) => candidate * power >= max) ?? 10;
  return step * power;
}

export function daySeries(counts: DayCounts, window: StatWindow, metric: ChartMetric): DaySeries {
  const points = daysBetween(window.current.from, window.today).map((day) => ({ day, value: measuredDayValue(counts, metric, day) }));
  const since = measuredSince(counts, metric);
  const waves =
    metric === "views"
      ? viewWaves(counts)
          .map((wave) => wave.start)
          .filter((day): day is Day => day !== null && day !== since && day >= window.current.from && day <= window.today)
      : [];
  return { metric, points, max: Math.max(0, ...points.map((point) => point.value ?? 0)), waves: [...new Set(waves)].sort() };
}

// ---------------------------------------------------------------------------------------------
// Izvori
// ---------------------------------------------------------------------------------------------

export type Origin = { iz: string | null; source: string | null; medium: string | null; campaign: string | null };

export const CHANNELS = ["facebook", "instagram", "google", "email", "guide", "tools", "meadow", "gallery", "other", "unknown"] as const;
export type Channel = (typeof CHANNELS)[number];

const FACEBOOK = /^(fb|facebook|meta|an|msg|messenger)$/;
const INSTAGRAM = /^(ig|instagram|threads|th)$/;
const PAID_MEDIUM = /^(cpc|ppc|cpm|cpv|paid([ _-].*)?|.*[_-]paid|oglas(i)?([ _-].*)?|ads?|display)$/;

/** Oglas se prepoznaje samo po oznaci na poveznici: `utm_medium` (npr. cpc, paid, oglas) ili izvor s „ads”. */
export function isPaidOrigin(origin: Origin): boolean {
  const source = (origin.source ?? "").toLowerCase();
  return PAID_MEDIUM.test((origin.medium ?? "").toLowerCase()) || /(^|[ ._-])ads?$/.test(source);
}

/**
 * Odakle je posjetitelj došao na stranicu. Vanjski izvor (`utm_source`) ima prednost pred mjestom na
 * stranici s kojeg je krenuo u izradu (`iz`): tko s Facebooka otvori članak pa krene u izradu, došao je s
 * Facebooka. `iz` pišu samo naše poveznice: „livada”, „galerija”, „alat-…” ili adresa članka.
 */
export function channelOf(origin: Origin): { channel: Channel; detail: string | null } {
  const source = (origin.source ?? "").toLowerCase().replace(/[ ._-]*(ads?|com|hr)$/, "").replace(/^(www|l|lm|m)\./, "");
  if (source !== "" && source !== "livada") {
    if (FACEBOOK.test(source)) return { channel: "facebook", detail: null };
    if (INSTAGRAM.test(source)) return { channel: "instagram", detail: null };
    if (source === "google") return { channel: "google", detail: null };
    if (source === "newsletter" || source === "email" || source === "e-mail") return { channel: "email", detail: null };
    return { channel: "other", detail: origin.source };
  }
  const place = origin.iz ?? "";
  if (place === "livada" || source === "livada") return { channel: "meadow", detail: null };
  if (place.startsWith("alat-")) return { channel: "tools", detail: null };
  if (place === "galerija") return { channel: "gallery", detail: null };
  if (place !== "") return { channel: "guide", detail: null };
  return { channel: "unknown", detail: null };
}

/** Kampanja koju je netko upisao u poveznicu; oznake naših vlastitih poveznica s Livade nisu kampanje. */
function campaignOf(origin: Origin): string | null {
  return (origin.source ?? "").toLowerCase() === "livada" ? null : origin.campaign;
}

export type SourceNumbers = { started: number; published: number; orders: number; revenue: number };
export type SourceRow = SourceNumbers & {
  channel: Channel;
  /** Naziv nepoznatog vanjskog izvora, kako je upisan u poveznicu. */
  detail: string | null;
  /** Kampanje ovog izvora (ili „bez kampanje”), od najveće. */
  campaigns: Array<SourceNumbers & { campaign: string | null; paid: boolean }>;
};

export type RawSource = Origin & SourceNumbers;

function readOrigin(row: Record<string, Json | undefined>): Origin {
  return { iz: text(row.iz), source: text(row.source), medium: text(row.medium), campaign: text(row.campaign) };
}

const NO_NUMBERS: SourceNumbers = { started: 0, published: 0, orders: 0, revenue: 0 };

function add<T extends SourceNumbers>(target: T, extra: SourceNumbers): T {
  return {
    ...target,
    started: target.started + extra.started,
    published: target.published + extra.published,
    orders: target.orders + extra.orders,
    revenue: target.revenue + extra.revenue,
  };
}

function bySize(a: SourceNumbers, b: SourceNumbers): number {
  return b.started - a.started || b.published - a.published || b.revenue - a.revenue;
}

/** Izvori složeni po čitljivim nazivima, od najbrojnijeg; nepoznato uvijek ostaje na popisu, na kraju. */
export function groupSources(raw: readonly RawSource[]): SourceRow[] {
  const rows = new Map<string, SourceRow>();
  for (const item of raw) {
    const { channel, detail } = channelOf(item);
    const key = `${channel}|${detail?.toLowerCase() ?? ""}`;
    const row = add(rows.get(key) ?? { channel, detail, campaigns: [], ...NO_NUMBERS }, item);
    const campaign = campaignOf(item);
    const paid = isPaidOrigin(item);
    const at = row.campaigns.findIndex((entry) => entry.campaign === campaign && entry.paid === paid);
    const campaigns = [...row.campaigns];
    if (at === -1) {
      campaigns.push(add({ campaign, paid, ...NO_NUMBERS }, item));
    } else {
      campaigns[at] = add(campaigns[at], item);
    }
    rows.set(key, { ...row, campaigns: campaigns.sort(bySize) });
  }
  return [...rows.values()].sort((a, b) => Number(a.channel === "unknown") - Number(b.channel === "unknown") || bySize(a, b));
}

export type ComparedSource = SourceRow & { previous: SourceNumbers | null };

/**
 * Izvori razdoblja uz iste brojke iz prethodnog. Izvor kojeg više nema ostaje na popisu s nulama, da se vidi
 * da je nestao. `previous` je null za cijeli popis kad prethodno razdoblje nije cijelo izmjereno.
 */
export function compareSources(current: readonly RawSource[], previous: readonly RawSource[] | null): ComparedSource[] {
  const now = groupSources(current);
  if (!previous) {
    return now.map((row) => ({ ...row, previous: null }));
  }
  const same = (a: SourceRow, b: SourceRow) => a.channel === b.channel && a.detail?.toLowerCase() === b.detail?.toLowerCase();
  const before = groupSources(previous);
  return [
    ...now,
    ...before.filter((row) => !now.some((item) => same(item, row))).map((row) => ({ ...row, ...NO_NUMBERS, campaigns: [] })),
  ]
    .map((row) => {
      const match = before.find((item) => same(item, row));
      return {
        ...row,
        previous: match
          ? { started: match.started, published: match.published, orders: match.orders, revenue: match.revenue }
          : NO_NUMBERS,
      };
    })
    .sort((a, b) => Number(a.channel === "unknown") - Number(b.channel === "unknown") || bySize(a, b));
}

// ---------------------------------------------------------------------------------------------
// Lijevak
// ---------------------------------------------------------------------------------------------

export const FUNNEL_STAGES = ["opened", "started", "photo", "review", "done"] as const;
export type FunnelStage = (typeof FUNNEL_STAGES)[number];
/**
 * `photo` su spomeni koji su prošli korak s fotografijom: dodali je ili je preskočili i nastavili.
 * `withPhoto` je koliko ih ju je stvarno dodalo.
 */
export type FunnelNumbers = Record<Exclude<FunnelStage, "opened">, number> & { withPhoto: number };
export const ENTRANCES = ["meadow", "ads", "other"] as const;
export type Entrance = (typeof ENTRANCES)[number];
export type RawFunnel = Origin & FunnelNumbers;

/** Ispod ovoliko započetih spomena ne govori se gdje ljudi odustaju: dvoje-troje ljudi nije obrazac. */
export const MIN_STARTED_FOR_LOSS = 10;

/** Udio se piše u postotku tek od ovolike osnove; „1 od 2” je jasnije od „50 %”. */
export const MIN_SHARE_BASE = 10;

/** Zadnja vrata prije izrade: gumb na Livadi ima prednost, zatim oznaka oglasa, sve ostalo je „ostalo”. */
export function entranceOf(origin: Origin): Entrance {
  if (origin.iz === "livada" || (origin.source ?? "").toLowerCase() === "livada") {
    return "meadow";
  }
  return isPaidOrigin(origin) ? "ads" : "other";
}

function sumFunnel(rows: readonly FunnelNumbers[]): FunnelNumbers {
  return rows.reduce<FunnelNumbers>(
    (sum, row) => ({
      started: sum.started + row.started,
      photo: sum.photo + row.photo,
      withPhoto: sum.withPhoto + row.withPhoto,
      review: sum.review + row.review,
      done: sum.done + row.done,
    }),
    { started: 0, photo: 0, withPhoto: 0, review: 0, done: 0 },
  );
}

export type FunnelView = {
  /** Prvi dan od kojeg se lijevak računa; null kad u razdoblju nema cijelog dana sa svim koracima. */
  from: Day | null;
  /** `of` je broj na prethodnom koraku; `share` je udio od njega, null kad je osnova premala za postotak. */
  stages: Array<{ stage: FunnelStage; count: number; of: number | null; share: number | null }>;
  /** Koliko je spomena stvarno dobilo fotografiju (ostali su je preskočili). */
  withPhoto: number;
  /** Korak ispred kojeg se izgubi najviše započetih spomena; null kad ih je premalo ili gubitka nema. */
  biggestLoss: { before: FunnelStage; after: FunnelStage; lost: number; of: number } | null;
  entrances: Array<FunnelNumbers & { entrance: Entrance }>;
};

/**
 * `opened` su otvaranja stranice /izradi, a ostalo spomeni; najveći gubitak se zato traži tek od upisa
 * imena dalje. Koraci su složeni tako da kasniji nikad nije veći od ranijeg, pa je razlika između dva
 * koraka točno broj spomena koji su ondje stali.
 */
export function buildFunnel(from: Day | null, opened: number, raw: readonly RawFunnel[]): FunnelView {
  const total = sumFunnel(raw);
  const count: Record<FunnelStage, number> = { opened, ...total };
  const stages = FUNNEL_STAGES.map((stage, index) => {
    const of = index === 0 ? null : count[FUNNEL_STAGES[index - 1]];
    return { stage, count: count[stage], of, share: of !== null && of >= MIN_SHARE_BASE ? count[stage] / of : null };
  });
  let biggestLoss: FunnelView["biggestLoss"] = null;
  if (total.started >= MIN_STARTED_FOR_LOSS) {
    for (let index = 2; index < FUNNEL_STAGES.length; index += 1) {
      const before = FUNNEL_STAGES[index - 1];
      const after = FUNNEL_STAGES[index];
      const lost = count[before] - count[after];
      if (lost > (biggestLoss?.lost ?? 0)) {
        biggestLoss = { before, after, lost, of: count[before] };
      }
    }
  }
  return {
    from,
    stages,
    withPhoto: total.withPhoto,
    biggestLoss,
    entrances: ENTRANCES.map((entrance) => ({ entrance, ...sumFunnel(raw.filter((row) => entranceOf(row) === entrance)) })),
  };
}

// ---------------------------------------------------------------------------------------------
// Odgovor funkcije `admin_statistics_period`
// ---------------------------------------------------------------------------------------------

export type PeriodDetails = {
  sources: RawSource[];
  funnelFrom: Day | null;
  funnel: RawFunnel[];
  articles: Array<{ slug: string; title: string; views: number }>;
  life: { litMemorials: number; publishedNow: number; everLit: number; messagesPending: number };
};

function rowsOf(value: Json | undefined): Array<Record<string, Json | undefined>> {
  return Array.isArray(value) ? value.map((row) => record(row)) : [];
}

export function readPeriodDetails(data: Json | undefined): PeriodDetails {
  const root = record(data);
  const life = record(root.life);
  return {
    sources: rowsOf(root.sources).map((row) => ({
      ...readOrigin(row),
      started: amount(row.started),
      published: amount(row.published),
      orders: amount(row.orders),
      revenue: amount(row.revenue),
    })),
    funnelFrom: dayOrNull(root.funnelFrom),
    funnel: rowsOf(root.funnel).map((row) => ({
      ...readOrigin(row),
      started: amount(row.started),
      photo: amount(row.photo),
      withPhoto: amount(row.with_photo),
      review: amount(row.review),
      done: amount(row.done),
    })),
    articles: rowsOf(root.articles).flatMap((row) => {
      const slug = text(row.slug);
      return slug ? [{ slug, title: text(row.title) ?? slug, views: amount(row.views) }] : [];
    }),
    life: {
      litMemorials: amount(life.litMemorials),
      publishedNow: amount(life.publishedNow),
      everLit: amount(life.everLit),
      messagesPending: amount(life.messagesPending),
    },
  };
}

// ---------------------------------------------------------------------------------------------
// Sažetak: što se iz brojki smije reći
// ---------------------------------------------------------------------------------------------

/** Mjere o kojima sažetak govori; prihod i otvorenja stranica imaju vlastitu rečenicu ili ih nema. */
export const TREND_METRICS = ["started", "published", "trails", "candles", "messages", "emails", "newsletter"] as const;
export type TrendMetric = (typeof TREND_METRICS)[number];

export type Trend = { metric: TrendMetric; current: number; previous: number };
export type TrendSummary =
  /** Prethodno razdoblje nije izmjereno. */
  | { kind: "not_measured"; since: Day | null }
  /** Sve zajedno premalo događaja da bi se išta reklo. */
  | { kind: "too_little" }
  /** Razlike su u granicama slučaja; `largest` je najveća među njima (null kad razlika uopće nema). */
  | { kind: "no_clear_change"; largest: Trend | null }
  | { kind: "changes"; up: Trend | null; down: Trend | null };

/** Najmanja razlika koja se uopće spominje. */
const MIN_CLEAR_DIFF = 5;
/**
 * Od koliko standardnih odstupanja je razlika jasna. Gleda se sedam mjera odjednom, pa bi uz uobičajena 2
 * gotovo svaki treći tjedan nešto „jasno” poraslo ili palo samo slučajno.
 */
const MIN_CLARITY = 2.5;
/** Ispod ovoliko događaja u oba razdoblja zajedno (sve mjere) podataka je premalo. */
const MIN_EVENTS = 20;

/**
 * Koliko je razlika jasna: broj standardnih odstupanja razlike dvaju nezavisnih brojanja. Razlika poput
 * 12 prema 7 (1,1) lako je slučajna, pa se u sažetku ne tumači kao rast.
 */
function clarity(current: number, previous: number): number {
  return current + previous === 0 ? 0 : Math.abs(current - previous) / Math.sqrt(current + previous);
}

export function summarizeTrends(metrics: readonly MetricSummary[]): TrendSummary {
  const trends: Trend[] = [];
  let since: Day | null = null;
  for (const metric of TREND_METRICS) {
    const item = metrics.find((candidate) => candidate.metric === metric);
    if (item?.comparison.kind === "change") {
      trends.push({ metric, current: item.value ?? 0, previous: item.comparison.previous });
    } else if (item) {
      since = item.comparison.day;
    }
  }
  if (trends.length === 0) {
    return { kind: "not_measured", since };
  }
  if (trends.reduce((sum, trend) => sum + trend.current + trend.previous, 0) < MIN_EVENTS) {
    return { kind: "too_little" };
  }
  const different = trends
    .filter((trend) => trend.current !== trend.previous)
    .sort((a, b) => clarity(b.current, b.previous) - clarity(a.current, a.previous));
  const clear = different.filter(
    (trend) => Math.abs(trend.current - trend.previous) >= MIN_CLEAR_DIFF && clarity(trend.current, trend.previous) >= MIN_CLARITY,
  );
  const up = clear.find((trend) => trend.current > trend.previous) ?? null;
  const down = clear.find((trend) => trend.current < trend.previous) ?? null;
  return up || down ? { kind: "changes", up, down } : { kind: "no_clear_change", largest: different[0] ?? null };
}

// ---------------------------------------------------------------------------------------------
// CSV za hrvatski Excel
// ---------------------------------------------------------------------------------------------

/**
 * Ćelija CSV-a. Tekst koji počinje znakom formule (=, +, -, @, tabulator, novi red) dobiva apostrof, da ga
 * Excel ne izvrši. Brojevi idu kao brojevi, s decimalnim zarezom; null je prazna ćelija.
 */
export function csvCell(value: string | number | null): string {
  if (value === null) {
    return "";
  }
  if (typeof value === "number") {
    return String(value).replace(".", ",");
  }
  const safe = /^\s*[=+\-@]|^[\t\r\n]/.test(value) ? `'${value}` : value;
  return /[";\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

/** Cijela datoteka: BOM (inače Excel krivo čita č, ć, ž, š, đ), točka-zarez i CRLF. */
export function csvFile(rows: ReadonlyArray<ReadonlyArray<string | number | null>>): string {
  return `\uFEFF${rows.map((row) => row.map(csvCell).join(";")).join("\r\n")}\r\n`;
}

/** Mjere u CSV-u, redom stupaca. Prihod je u eurima. */
export const CSV_METRICS = [
  "views",
  "views:/",
  "views:/izradi",
  "views:/livada",
  "views:/cjenik",
  "views:/primjer",
  "views:/poklon",
  "views:/popust",
  "views:/pokazi-ljubimca",
  "views:/pokazi-ljubimca/objavi",
  "views:/vodic",
  "views:/imenik",
  "views:/spomen",
  "started",
  "published",
  "trails",
  "orders",
  "revenue",
  "refund_cents",
  "emails",
  "newsletter",
  "candles",
  "candle_visitors",
  "messages",
] as const satisfies readonly Metric[];
export type CsvMetric = (typeof CSV_METRICS)[number];

const MONEY: readonly Metric[] = ["revenue", "refund_cents"];

/** Redak po danu, najstariji prvi, s današnjim (nepotpunim) na kraju. Dan prije početka mjerenja ima praznu ćeliju. */
export function csvRows(
  counts: DayCounts,
  window: StatWindow,
  labels: { day: string; note: string; today: string; metrics: Record<CsvMetric, string> },
): Array<Array<string | number | null>> {
  return [
    [labels.day, ...CSV_METRICS.map((metric) => labels.metrics[metric]), labels.note],
    ...daysBetween(window.current.from, window.today).map((day) => [
      day,
      ...CSV_METRICS.map((metric) => {
        const value = measuredDayValue(counts, metric, day);
        return value !== null && MONEY.includes(metric) ? value / 100 : value;
      }),
      day === window.today ? labels.today : null,
    ]),
  ];
}
