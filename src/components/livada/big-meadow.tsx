"use client";

/* eslint-disable @next/next/no-img-element -- slike poslužuje vlastita ruta koja provjerava pristup */
import Link from "next/link";
import type { Route } from "next";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { formatPetDate, type DatePrecision } from "@/lib/format";
import { photoUrl } from "@/lib/memorial";
import {
  MEADOW_PETALS,
  MEADOW_SPECIES,
  PAD_COUNT,
  PETAL_COLORS,
  PHASE_COLORS,
  WEEK_THRESHOLD,
  ALWAYS_SHOWN,
  MEADOW_ZONES,
  PRINT_CAPACITY,
  POND,
  ZONE_CAPACITY,
  SCENE_COLORS,
  SEASON_COLORS,
  SPECIES_COLORS,
  cardPlace,
  checkFlowerName,
  dayPhase,
  daysInRememberMonth,
  flowerPosition,
  homeView,
  meadowBounds,
  memorialStartHref,
  newInLastWeek,
  parseClaimHash,
  padOutline,
  pickLabels,
  printFrame,
  printRadius,
  printsToShow,
  seasonOf,
  zoneOf,
  type Freshness,
  type MeadowPetal,
  type MeadowRow,
  type MeadowSpecies,
  type MeadowZone,
} from "@/lib/meadow";
import { placeText, todayLine } from "@/lib/meadow-text";
import { fill, plural } from "@/lib/text";
import { meadow as t } from "@/messages/hr/meadow";
import { CandleIcon, FitIcon, PawIcon } from "@/components/icons";
import { takePrivateHash } from "@/components/consent/private-hash";
import { trackEvent } from "@/components/consent/track-event";
import { readMine, rememberMine } from "./mine";
import { ShareSheet } from "@/components/share-sheet";
import { share } from "@/messages/hr/share";

type Flower = {
  number: number;
  name: string;
  species: MeadowSpecies;
  petal: MeadowPetal;
  slug: string;
  day: string;
  zone: MeadowZone;
  zoneIndex: number;
  x: number;
  y: number;
  search: string;
  fresh: Freshness;
};

/** Podaci spomena za karticu cvijeta; stižu s poslužitelja tek kad se kartica otvori. */
type MemorialInfo = {
  slug: string;
  coverPhotoId: string | null;
  birthDate: string | null;
  birthPrecision: DatePrecision;
  deathDate: string | null;
  deathPrecision: DatePrecision;
  candleCount: number;
};

const FLOWER_SIZE = 26;
const CELL = 120;
const TUFT_CELL = 70;
const MAX_SCALE = 2.6;
const SMALL_SCREEN = "(max-width: 639px)";
/** Polumjer zone dodira oko cvijeta u pikselima zaslona. */
const TOUCH_RADIUS = 24;
const FILTERS = ["all", "pas", "macka", "kunic", "ptica", "drugo", "spomen"] as const;
type Filter = (typeof FILTERS)[number];

function plainSearch(text: string): string {
  return text.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/g, "d");
}

function toFlower(row: MeadowRow): Flower {
  const [number, name, speciesIndex, petalIndex, slug, day, zoneIndex, fresh] = row;
  const species = MEADOW_SPECIES[speciesIndex] ?? "drugo";
  const zone = zoneOf(species);
  const { x, y } = flowerPosition(zone, zoneIndex);
  return {
    number,
    name,
    species,
    petal: MEADOW_PETALS[petalIndex] ?? "terakota",
    slug,
    day,
    zone,
    zoneIndex,
    x,
    y,
    search: plainSearch(name),
    fresh: fresh === 1 || fresh === 2 ? fresh : 0,
  };
}

/** Stalan pseudoslučajan broj u [0, 1) za cijeli broj; služi za travu i primjer livade. */
function hash(n: number): number {
  let x = Math.imul(n ^ 0x9e3779b9, 0x85ebca6b);
  x ^= x >>> 13;
  x = Math.imul(x, 0xc2b2ae35);
  x ^= x >>> 16;
  return (x >>> 0) / 4294967296;
}

/** Izmišljena puna livada za primjer: uvijek ista, jasno označena, bez stvarnih imena. */
function demoRows(): MeadowRow[] {
  const names = t.demo.names;
  const start = Date.UTC(2025, 0, 1);
  const counters: Record<MeadowZone, number> = { psi: 0, macke: 0, mali: 0, ptice: 0, ostali: 0 };
  return Array.from({ length: t.demo.count }, (_, index) => {
    const number = index + 1;
    const day = new Date(start + Math.floor(hash(number * 7) * 690) * 86_400_000).toISOString().slice(0, 10);
    // Kao u stvarnosti: najviše pasa i mačaka, poneki kunić, ptica i drugi ljubimac.
    const roll = hash(number * 5);
    const speciesIndex = roll < 0.55 ? 0 : roll < 0.9 ? 1 : roll < 0.94 ? 2 : roll < 0.97 ? 3 : 4;
    const zone = zoneOf(MEADOW_SPECIES[speciesIndex]);
    counters[zone] += 1;
    return [
      number,
      names[Math.floor(hash(number * 3) * names.length)],
      speciesIndex,
      Math.floor(hash(number * 11) * MEADOW_PETALS.length),
      "",
      day,
      counters[zone],
      0,
    ];
  });
}

/** Svijet koji filtar prikazuje; „svi” i „sa spomenom” vode na livadu pasa. */
function filterZone(filter: Filter): MeadowZone {
  return filter === "macka" ? "macke" : filter === "kunic" ? "mali" : filter === "ptica" ? "ptice" : filter === "drugo" ? "ostali" : "psi";
}

/** Veličina slova imena ispod cvijeta visokog `flowerPx` piksela. */
function nameFontSize(flowerPx: number): number {
  return Math.round(Math.min(18, Math.max(11, flowerPx * 0.36)));
}

/** Je li otvoren prozor za dijeljenje: tipka Escape tada zatvara samo njega. */
function shareOpen(): boolean {
  return document.querySelector("dialog[open]") !== null;
}

/** Kad je cvjetova malo, crtaju se veći, da se vide i kad je prikazana cijela livada. */
function minFlowerPx(count: number): number {
  return count < 40 ? 24 : count < 400 ? 9 : 0;
}

function placeLabel(flower: Flower): string {
  return placeText(flower.species, flower.zoneIndex);
}

/** Velika livada: svaki ljubimac je cvijet; cvjetovi popunjavaju otiske šapa koji tvore trag. */
export function BigMeadow({ afterCanvas }: { afterCanvas?: ReactNode }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [realFlowers, setRealFlowers] = useState<Flower[] | null>(null);
  const [demo, setDemo] = useState(false);
  const demoFlowers = useMemo(() => (demo ? demoRows().map(toFlower) : null), [demo]);
  const flowers = demo ? demoFlowers : realFlowers;
  const [failed, setFailed] = useState(false);
  const [missing, setMissing] = useState<number | null>(null);
  const [selected, setSelected] = useState<Flower | null>(null);
  const [mine, setMine] = useState<number[]>([]);
  const [query, setQuery] = useState("");
  // Obrazac za trag; ime stiže iz pretrage ili iz poveznice (#trag&ime=…).
  const [claim, setClaim] = useState<{ name: string } | null>(null);
  const claimOpen = claim !== null;
  const closeClaim = useCallback(() => setClaim(null), []);
  const [onScreen, setOnScreen] = useState(true);
  const [toast, setToast] = useState<string | null>(null);
  const [cardPos, setCardPos] = useState<{ left: number; top: number } | null>(null);
  const [full, setFull] = useState(false);
  const [small, setSmall] = useState(false);
  const [filter, setFilter] = useState<Filter>("all");
  const [walking, setWalking] = useState(false);
  const [walkCaption, setWalkCaption] = useState("");
  const [zoomedIn, setZoomedIn] = useState(false);
  // Podaci spomena za otvorenu karticu: undefined dok se čekaju, null kad spomen (više) nije javan.
  const [memorialInfo, setMemorialInfo] = useState<{ number: number; info: MemorialInfo | null } | null>(null);
  const [todayText, setTodayText] = useState("");
  const interactive = full || !small;
  // Livada u stranici na tabletu i računalu ne preuzima kotačić ni jedan prst: oni pomiču stranicu.
  const embedded = interactive && !full;
  const [hint, setHint] = useState<{ key: keyof typeof t.hints; shown: boolean } | null>(null);

  const view = useRef({ x: 0, y: 0, scale: 1 });
  const size = useRef({ w: 0, h: 0, dpr: 1 });
  const fly = useRef<{ x: number; y: number; scale: number } | null>(null);
  const dirty = useRef(true);
  const fontFamily = useRef("system-ui, sans-serif");
  const cardRef = useRef<HTMLDivElement>(null);
  const searchInput = useRef<HTMLInputElement>(null);
  const wantSearchFocus = useRef(false);
  const wantOverview = useRef(false);
  const pendingFocus = useRef<Flower | null>(null);
  const pushedFull = useRef(false);
  const zoomedRef = useRef(false);
  const walk = useRef<{ path: Array<{ x: number; y: number }>; total: number; distance: number; lastStep: number } | null>(null);
  const bloom = useRef<{ number: number; start: number } | null>(null);
  const minimapRef = useRef<HTMLCanvasElement>(null);
  const minimapTransform = useRef({ m: 1, ox: 0, oy: 0 });

  const byNumber = useMemo(() => new Map((flowers ?? []).map((flower) => [flower.number, flower])), [flowers]);
  const maxByZone = useMemo(() => {
    const max: Record<MeadowZone, number> = { psi: 0, macke: 0, mali: 0, ptice: 0, ostali: 0 };
    for (const flower of flowers ?? []) max[flower.zone] = Math.max(max[flower.zone], flower.zoneIndex);
    return max;
  }, [flowers]);
  const maxKey = MEADOW_ZONES.map((zone) => maxByZone[zone]).join(",");
  // eslint-disable-next-line react-hooks/exhaustive-deps -- ključ se mijenja točno kad se mijenja broj mjesta po svijetu
  const bounds = useMemo(() => meadowBounds(maxByZone), [maxKey]);
  const shownZones = useMemo(
    () => MEADOW_ZONES.filter((zone) => ALWAYS_SHOWN.includes(zone) || maxByZone[zone] > 0),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- isto kao gore
    [maxKey],
  );
  const prints = useMemo(() => {
    return shownZones.flatMap((zone) =>
      Array.from({ length: printsToShow(zone, maxByZone[zone]) }, (_, p) => ({
        zone,
        index: p,
        frame: printFrame(zone, p),
        pads: Array.from({ length: PAD_COUNT }, (_, k) => padOutline(zone, p, k)),
        empty: p * ZONE_CAPACITY[zone] >= maxByZone[zone],
      })),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps -- isto kao gore
  }, [shownZones, maxKey]);
  /** Stabla po krajoliku: stalna mjesta, dalje od otisaka, staza i jezera. */
  const trees = useMemo(() => {
    const list: Array<{ x: number; y: number; r: number }> = [];
    const step = 1500;
    for (let gx = Math.floor(bounds.minX / step); gx <= Math.ceil(bounds.maxX / step); gx++) {
      for (let gy = Math.floor((bounds.minY + 600) / step); gy <= Math.ceil(bounds.maxY / step); gy++) {
        const seed = gx * 92821 + gy * 68917;
        if (hash(seed) < 0.55) continue;
        const x = (gx + hash(seed + 1)) * step;
        const y = (gy + hash(seed + 2)) * step;
        const r = 150 + hash(seed + 3) * 150;
        if (Math.hypot((x - POND.x) / (POND.rx + 350), (y - POND.y) / (POND.ry + 350)) < 1) continue;
        if (prints.some((print) => Math.hypot(print.frame.x - x, print.frame.y - y) < printRadius(print.zone) + r + 120)) continue;
        if (MEADOW_ZONES.some((zone) => Math.hypot(printFrame(zone, 0).x - x, printFrame(zone, 0).y - y) < printRadius(zone) + r + 400)) continue;
        list.push({ x, y, r });
      }
    }
    return list;
  }, [bounds, prints]);
  const grid = useMemo(() => {
    const cells = new Map<string, Flower[]>();
    for (const flower of flowers ?? []) {
      const key = `${Math.floor(flower.x / CELL)}:${Math.floor(flower.y / CELL)}`;
      const list = cells.get(key);
      if (list) list.push(flower);
      else cells.set(key, [flower]);
    }
    return cells;
  }, [flowers]);
  const mineNumbers = useMemo(() => new Set(demo ? [] : mine), [mine, demo]);

  // Veličina zaslona: na mobitelu je livada u stranici pregled, a prava livada otvara se preko cijelog zaslona.
  useEffect(() => {
    const media = window.matchMedia(SMALL_SCREEN);
    const update = () => setSmall(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);

  // Učitavanje cvjetova i vlastitih tragova iz preglednika.
  useEffect(() => {
    let cancelled = false;
    const load = (fresh: boolean): Promise<MeadowRow[]> =>
      fetch(fresh ? "/api/livada/tragovi?svjeze=1" : "/api/livada/tragovi", fresh ? { cache: "no-store" } : undefined)
        .then((response) => (response.ok ? response.json() : Promise.reject(new Error(String(response.status)))))
        .then((data: { rows: MeadowRow[] }) => data.rows);
    const wanted = Number(new URLSearchParams(window.location.search).get("trag"));
    load(false)
      .then(async (rows) => {
        // Preglednik popis pamti nekoliko minuta, pa upravo poslanog traga u njemu nema: odmah se traži svjež.
        if (Number.isInteger(wanted) && wanted > 0 && !rows.some((row) => row[0] === wanted)) {
          rows = await load(true).catch(() => rows);
          if (!cancelled && !rows.some((row) => row[0] === wanted)) setMissing(wanted);
        }
        if (!cancelled) {
          setMine(readMine());
          setRealFlowers(rows.map(toFlower));
        }
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const minScale = useCallback(() => {
    const { w, h } = size.current;
    return Math.min(w / (bounds.maxX - bounds.minX), h / (bounds.maxY - bounds.minY)) * 0.95;
  }, [bounds]);

  const clamp = useCallback(() => {
    const v = view.current;
    v.scale = Math.min(MAX_SCALE, Math.max(minScale(), v.scale));
    v.x = Math.min(bounds.maxX, Math.max(bounds.minX, v.x));
    v.y = Math.min(bounds.maxY, Math.max(bounds.minY, v.y));
    dirty.current = true;
  }, [bounds, minScale]);

  const overview = useCallback(
    () => ({ x: (bounds.minX + bounds.maxX) / 2, y: (bounds.minY + bounds.maxY) / 2, scale: minScale() }),
    [bounds, minScale],
  );

  const showAll = useCallback(() => {
    fly.current = overview();
  }, [overview]);

  // Početni pogled: najbrojniji svijet, ondje gdje je najviše cvjetova na okupu, dovoljno blizu da se čitaju imena.
  const homePoints = useMemo(() => {
    if (demo || !flowers) return [];
    const byZone = new Map<MeadowZone, Flower[]>();
    for (const flower of flowers) byZone.set(flower.zone, [...(byZone.get(flower.zone) ?? []), flower]);
    return [...byZone.values()].reduce<Flower[]>((most, list) => (list.length > most.length ? list : most), []);
  }, [flowers, demo]);
  const home = useCallback(() => {
    const target = homeView(homePoints, size.current.w, size.current.h);
    if (!target) return overview();
    return { x: target.x, y: target.y, scale: Math.min(MAX_SCALE, Math.max(minScale(), target.scale)) };
  }, [homePoints, overview, minScale]);

  const focus = useCallback((flower: Flower, open = true) => {
    const scale = Math.min(MAX_SCALE, Math.max(1.8, view.current.scale));
    // Na mobitelu je kartica ladica pri dnu, pa cvijet dolazi u gornji dio zaslona, ispod pretrage i filtara.
    // Na računalu dolazi malo ispod sredine, da kartica stane iznad njega i ne prekrije ime.
    const shift = window.matchMedia(SMALL_SCREEN).matches ? (size.current.h * 0.1) / scale : -Math.min(170, size.current.h * 0.28) / scale;
    fly.current = { x: flower.x, y: flower.y + shift, scale };
    if (open) setSelected(flower);
  }, []);

  // Mini-karta i šetnja mijenjaju što se crta povrh livade.
  useEffect(() => {
    dirty.current = true;
  }, [zoomedIn, walking]);

  // Nakon zatvaranja cijelog zaslona pregled u stranici opet pokazuje početni pogled na cvjetove.
  const wasFull = useRef(false);
  useEffect(() => {
    if (wasFull.current && !full) {
      const timer = window.setTimeout(() => {
        fly.current = home();
      }, 80);
      wasFull.current = full;
      return () => window.clearTimeout(timer);
    }
    wasFull.current = full;
  }, [full, home]);

  // Cijeli zaslon: na mobitelu ulaz preko povijesti, pa tipka „natrag” zatvara livadu.
  const enterFull = useCallback((target?: Flower | null) => {
    pendingFocus.current = target ?? null;
    setFull(true);
    if (window.matchMedia(SMALL_SCREEN).matches && !pushedFull.current) {
      window.history.pushState({ livadaFull: true }, "");
      pushedFull.current = true;
    }
  }, []);

  const stopWalk = useCallback(() => {
    if (walk.current) {
      walk.current = null;
      setWalking(false);
      setWalkCaption("");
    }
  }, []);

  // Izlazak iz cijelog zaslona, gumbom ili tipkom „natrag”: šetnja staje, a kartica se zatvara.
  const leaveFull = useCallback(() => {
    stopWalk();
    setSelected(null);
    setFull(false);
  }, [stopWalk]);

  const exitFull = useCallback(() => {
    if (pushedFull.current) {
      pushedFull.current = false;
      window.history.back();
    }
    leaveFull();
  }, [leaveFull]);

  // Pretraga na mobitelu otvara cijeli zaslon, gdje je polje na drugom mjestu u stranici. Fokus se vraća odmah,
  // u istom dodiru, da tipkovnica ostane otvorena.
  useLayoutEffect(() => {
    if (full && wantSearchFocus.current) searchInput.current?.focus({ preventScroll: true });
    wantSearchFocus.current = false;
  }, [full]);

  // Veličina platna i prvi pogled (cvjetovi izbliza ili trag iz poveznice).
  const placedInitial = useRef(false);
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !flowers) return;
    fontFamily.current = getComputedStyle(canvas).fontFamily || fontFamily.current;
    const resize = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      size.current = { w, h, dpr };
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      clamp();
    };
    resize();
    if (!placedInitial.current) {
      placedInitial.current = true;
      view.current = home();
      clamp();
      const wanted = Number(new URLSearchParams(window.location.search).get("trag"));
      const target = Number.isInteger(wanted) ? byNumber.get(wanted) : undefined;
      if (target) {
        // Uz „smanji pokrete” platno se ne crta stalno, pa bi cvijet ostao na početku rasta i ne bi se vidio.
        if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
          bloom.current = { number: target.number, start: performance.now() + 700 };
        }
        // Poveznica na trag: na mobitelu se livada otvara preko cijelog zaslona, na računalu se pomakne u pogled.
        if (window.matchMedia(SMALL_SCREEN).matches) {
          window.setTimeout(() => enterFull(target), 0);
        } else {
          canvas.scrollIntoView({ block: "center" });
          window.setTimeout(() => focus(target), 300);
        }
      }
    }
    if (wantOverview.current) {
      wantOverview.current = false;
      // Primjer pune livade pokazuje se cijeli; prava livada vraća se na pogled izbliza.
      view.current = home();
      clamp();
    }
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    return () => observer.disconnect();
  }, [flowers, bounds, byNumber, clamp, focus, home, enterFull]);

  // Platno se crta samo dok se vidi: izvan zaslona i u pozadinskoj kartici preglednika crtanje stane.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let intersecting = true;
    const update = () => setOnScreen(intersecting && document.visibilityState !== "hidden");
    const observer =
      typeof IntersectionObserver === "function"
        ? new IntersectionObserver((entries) => {
            intersecting = entries[entries.length - 1]?.isIntersecting ?? true;
            update();
          })
        : null;
    observer?.observe(canvas);
    document.addEventListener("visibilitychange", update);
    return () => {
      observer?.disconnect();
      document.removeEventListener("visibilitychange", update);
    };
  }, []);

  // Redak „Danas na livadi”: računa se u pregledniku nakon učitavanja (po zagrebačkom vremenu), pa prerenderirana
  // stranica ne nosi zastarjelo doba dana; provjerava se svakih pet minuta.
  useEffect(() => {
    const update = () => setTodayText(todayLine(new Date()));
    update();
    const timer = window.setInterval(update, 5 * 60 * 1000);
    return () => window.clearInterval(timer);
  }, []);

  // Kartica cvijeta sa spomenom: fotografija, godine i svijeće dohvaćaju se tek kad se kartica otvori.
  const selectedNumber = selected?.number ?? 0;
  const selectedSlug = selected?.slug ?? "";
  useEffect(() => {
    if (demo || selectedNumber === 0 || selectedSlug === "") return;
    let cancelled = false;
    fetch(`/api/livada/kartica/${selectedNumber}`)
      .then((response) => (response.ok ? (response.json() as Promise<MemorialInfo>) : response.status === 404 ? null : Promise.reject(new Error(String(response.status)))))
      .then((info) => {
        if (!cancelled) setMemorialInfo({ number: selectedNumber, info });
      })
      .catch(() => {
        // Bez podataka kartica ostaje kakva je: ime, mjesto i poveznica na spomen.
      });
    return () => {
      cancelled = true;
    };
  }, [demo, selectedNumber, selectedSlug]);

  // Poveznica #trag ili #trag&ime=Medo (npr. iz odgovora na komentar) odmah otvara obrazac s upisanim imenom.
  // Dio iza znaka # odmah se miče iz adrese, da ime ljubimca ne ostane u njoj.
  useEffect(() => {
    const read = () => {
      // Ako je mjerenje već maknulo dio iza # iz adrese, čita se ondje gdje ga je ostavilo.
      const wanted = parseClaimHash(window.location.hash) ?? parseClaimHash(takePrivateHash());
      if (!wanted) return;
      window.history.replaceState(window.history.state, "", window.location.pathname + window.location.search);
      setDemo(false);
      stopWalk();
      setClaim(wanted);
    };
    read();
    window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
  }, [stopWalk]);

  // Crtanje: prizor se iscrtava kad se nešto promijeni; njihanje, cvjetanje, šetnja i čestice godišnjeg doba
  // crtaju se do 30 puta u sekundi, i nikad kad posjetitelj traži manje kretanja.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !flowers || !onScreen) return;
    const main = canvas.getContext("2d");
    const sceneCanvas = document.createElement("canvas");
    const sceneCtx = sceneCanvas.getContext("2d");
    if (!main || !sceneCtx) return;
    let frame = 0;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    // Doba dana i godišnje doba po zagrebačkom vremenu; provjerava se svakih pet minuta.
    let palette = PHASE_COLORS[dayPhase(new Date())];
    let season = seasonOf(new Date());
    let seasonColors = SEASON_COLORS[season];
    const phaseTimer = window.setInterval(() => {
      palette = PHASE_COLORS[dayPhase(new Date())];
      season = seasonOf(new Date());
      seasonColors = SEASON_COLORS[season];
      dirty.current = true;
    }, 5 * 60 * 1000);
    const lastFrame = prints.reduce((top, print) => (print.frame.y < top.y ? print.frame : top), prints[0].frame);
    const matches = (f: Flower) =>
      filter === "all" ? true : filter === "spomen" ? f.slug !== "" : f.species === filter;

    // Širine imena pamte se po veličini slova, jer se prizor uz njihanje crta do 30 puta u sekundi.
    let nameWidths = { font: "", half: new Map<string, number>() };

    // Prizor se crta na zasebno platno; čestice godišnjeg doba i mini-karta idu povrh njega.
    const drawScene = (ctx: CanvasRenderingContext2D, now: number, sway: boolean) => {
      const { w, h, dpr } = size.current;
      const v = view.current;
      const sx = (x: number) => (x - v.x) * v.scale + w / 2;
      const sy = (y: number) => (y - v.y) * v.scale + h / 2;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      // Nebo iznad zadnjeg otiska: trag vodi prema obzoru.
      const horizonWorld = bounds.minY + 400;
      const horizonY = sy(horizonWorld);
      const sky = ctx.createLinearGradient(0, Math.min(0, horizonY - 400 * v.scale), 0, Math.max(1, horizonY));
      sky.addColorStop(0, palette.skyTop);
      sky.addColorStop(1, palette.sky);
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, h);

      if (horizonY > 0) {
        const sunX = sx(lastFrame.x + 420);
        const sunR = Math.max(26, 150 * v.scale);
        if (palette.sunHeight >= 0) {
          const sunY = horizonY - sunR * palette.sunHeight * 1.6;
          ctx.fillStyle = SCENE_COLORS.sun;
          ctx.beginPath();
          ctx.arc(sunX, sunY, sunR, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = SCENE_COLORS.sunRing;
          ctx.lineWidth = 2;
          for (const k of [1.45, 1.95]) {
            ctx.beginPath();
            ctx.arc(sunX, sunY, sunR * k, 0, Math.PI * 2);
            ctx.stroke();
          }
        } else {
          // Noć: mjesec i nekoliko zvijezda, i dalje toplih boja.
          ctx.fillStyle = SCENE_COLORS.star;
          const shift = v.x * v.scale * 0.08;
          for (let k = 0; k < 46; k++) {
            const x = ((hash(k * 13) * (w + 200) - shift) % (w + 200) + (w + 200)) % (w + 200) - 100;
            const y = horizonY - 30 - hash(k * 29) * Math.min(horizonY, 420);
            if (y < 0) continue;
            ctx.beginPath();
            ctx.arc(x, y, 0.8 + hash(k * 31) * 1.3, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.beginPath();
          ctx.arc(sunX, horizonY - sunR * 1.9, sunR * 0.55, 0, Math.PI * 2);
          ctx.fill();
        }

        // Daleka brda: pomiču se sporije od livade, pa se vidi dubina.
        const hills = (color: string, factor: number, amp: number, period: number) => {
          const offset = v.x * v.scale * factor;
          ctx.fillStyle = color;
          ctx.beginPath();
          ctx.moveTo(0, horizonY + 1);
          for (let x = 0; x <= w + 24; x += 24) {
            const u = (x + offset) / period;
            const y = horizonY - amp * (0.55 + 0.35 * Math.sin(u * Math.PI * 2) + 0.1 * Math.sin(u * Math.PI * 5.3));
            ctx.lineTo(x, y);
          }
          ctx.lineTo(w, horizonY + 1);
          ctx.closePath();
          ctx.fill();
        };
        const depth = Math.sqrt(v.scale);
        hills(palette.hillFar, 0.25, 70 * depth, 520 * depth);
        hills(palette.hillNear, 0.5, 38 * depth, 340 * depth);
      }

      const ground = ctx.createLinearGradient(0, horizonY, 0, sy(bounds.maxY));
      ground.addColorStop(0, seasonColors.ground);
      ground.addColorStop(1, seasonColors.groundDeep);
      ctx.fillStyle = ground;
      ctx.fillRect(0, Math.max(0, horizonY), w, h);
      if (palette.sunHeight < 0) {
        ctx.fillStyle = SCENE_COLORS.night;
        ctx.fillRect(0, Math.max(0, horizonY), w, h);
      }

      const left = v.x - w / 2 / v.scale;
      const right = v.x + w / 2 / v.scale;
      const top = v.y - h / 2 / v.scale;
      const bottom = v.y + h / 2 / v.scale;

      // Staze od jezera do prvog otiska svakog svijeta.
      ctx.strokeStyle = SCENE_COLORS.sand;
      ctx.lineCap = "round";
      ctx.lineWidth = Math.max(2, 150 * v.scale);
      for (const zone of shownZones) {
        const first = printFrame(zone, 0);
        const angle = Math.atan2(first.y - POND.y, first.x - POND.x);
        const startX = POND.x + Math.cos(angle) * POND.rx * 0.92;
        const startY = POND.y + Math.sin(angle) * POND.ry * 0.92;
        ctx.beginPath();
        ctx.moveTo(sx(startX), sy(startY));
        ctx.quadraticCurveTo(sx((startX + first.x) / 2 + 220), sy((startY + first.y) / 2), sx(first.x), sy(first.y));
        ctx.stroke();
      }

      // Tlo svakog svijeta: mačji vrt s niskom ogradom, djetelina, pješčana obala, staza s gredicama.
      for (const print of prints) {
        const { frame, zone } = print;
        const r = printRadius(zone);
        if (frame.x + r < left || frame.x - r > right || frame.y + r < top || frame.y - r > bottom || zone === "psi") continue;
        ctx.beginPath();
        ctx.ellipse(sx(frame.x), sy(frame.y), r * 0.88 * v.scale, r * 0.78 * v.scale, frame.rot, 0, Math.PI * 2);
        ctx.fillStyle = zone === "macke" ? SCENE_COLORS.garden : zone === "mali" ? SCENE_COLORS.clover : zone === "ptice" ? SCENE_COLORS.shore : SCENE_COLORS.sand;
        if (zone !== "ostali") ctx.fill();
        if (zone === "macke") {
          ctx.setLineDash([Math.max(3, 30 * v.scale), Math.max(3, 18 * v.scale)]);
          ctx.strokeStyle = SCENE_COLORS.fence;
          ctx.lineWidth = Math.max(1.2, 12 * v.scale);
          ctx.stroke();
          ctx.setLineDash([]);
        }
        if (zone === "ostali") {
          // Gredice uz stazu povezuje šljunčani put.
          const centers = print.pads.map((outline) => ({
            x: outline.reduce((sum, p) => sum + p.x, 0) / outline.length,
            y: outline.reduce((sum, p) => sum + p.y, 0) / outline.length,
          }));
          ctx.strokeStyle = SCENE_COLORS.sand;
          ctx.lineWidth = Math.max(2, 120 * v.scale);
          ctx.beginPath();
          centers.forEach((c, i) => (i === 0 ? ctx.moveTo(sx(c.x), sy(c.y)) : ctx.lineTo(sx(c.x), sy(c.y))));
          ctx.stroke();
        }
      }

      // Jezero s lokvanjima i mreškanjem; zimi se uz rub uhvati led.
      if (POND.x + POND.rx > left && POND.x - POND.rx < right && POND.y + POND.ry > top && POND.y - POND.ry < bottom) {
        ctx.fillStyle = seasonColors.water;
        ctx.beginPath();
        ctx.ellipse(sx(POND.x), sy(POND.y), POND.rx * v.scale, POND.ry * v.scale, 0, 0, Math.PI * 2);
        ctx.fill();
        if (season === "zima") {
          ctx.strokeStyle = SCENE_COLORS.ice;
          ctx.lineWidth = 70 * v.scale;
          ctx.beginPath();
          ctx.ellipse(sx(POND.x), sy(POND.y), (POND.rx - 35) * v.scale, (POND.ry - 35) * v.scale, 0, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.strokeStyle = SCENE_COLORS.waterRipple;
        ctx.lineWidth = 1.5;
        for (let k = 0; k < 3; k++) {
          const phase = ((now / 4000 + k / 3) % 1);
          ctx.globalAlpha = 1 - phase;
          ctx.beginPath();
          ctx.ellipse(sx(POND.x + 260), sy(POND.y - 90), (60 + phase * 260) * v.scale, (34 + phase * 150) * v.scale, 0, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.globalAlpha = 1;
        for (let k = 0; k < 26; k++) {
          const r = Math.sqrt((k + 0.5) / 26) * 0.8;
          const a = k * 2.39996;
          const lx = sx(POND.x + Math.cos(a) * r * POND.rx);
          const ly = sy(POND.y + Math.sin(a) * r * POND.ry);
          const size = (26 + hash(k * 7) * 18) * v.scale;
          ctx.fillStyle = seasonColors.lily;
          ctx.beginPath();
          ctx.moveTo(lx, ly);
          ctx.arc(lx, ly, Math.max(1.2, size), 0.45, Math.PI * 2 - 0.1);
          ctx.fill();
          if (season !== "zima" && hash(k * 3) < 0.3 && size > 4) {
            ctx.fillStyle = SCENE_COLORS.lilyFlower;
            ctx.beginPath();
            ctx.arc(lx + size * 0.2, ly - size * 0.2, size * 0.38, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }

      // Otisci na travi: popunjeni su pokošeni, sljedeći je tek naznačen.
      for (const print of prints) {
        const { frame, zone } = print;
        const radius = printRadius(zone);
        if (frame.x + radius < left || frame.x - radius > right || frame.y + radius < top || frame.y - radius > bottom) {
          continue;
        }
        for (const outline of print.pads) {
          ctx.beginPath();
          outline.forEach((point, index) => (index === 0 ? ctx.moveTo(sx(point.x), sy(point.y)) : ctx.lineTo(sx(point.x), sy(point.y))));
          ctx.closePath();
          ctx.fillStyle = SCENE_COLORS.pawGhost;
          ctx.fill();
          if (print.empty) {
            ctx.setLineDash([6, 7]);
            ctx.strokeStyle = SCENE_COLORS.pawNext;
            ctx.lineWidth = 1.5;
            ctx.stroke();
            ctx.setLineDash([]);
          }
        }
        if (print.empty && radius * v.scale > 70) {
          const label = print.index === 0 ? t.firstPrint : t.nextPrint;
          const fontSize = Math.round(Math.min(18, Math.max(12, radius * v.scale * 0.055)));
          ctx.font = `700 ${fontSize}px ${fontFamily.current}`;
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.lineWidth = 4;
          ctx.strokeStyle = SCENE_COLORS.labelHalo;
          ctx.strokeText(label, sx(frame.x), sy(frame.y));
          ctx.fillStyle = SCENE_COLORS.label;
          ctx.fillText(label, sx(frame.x), sy(frame.y));
        }
      }

      // Stabla: sjena, krošnja koja se lagano njiše; zimi snijeg, u proljeće cvat.
      for (const tree of trees) {
        const r = tree.r * v.scale;
        const x = sx(tree.x);
        const y = sy(tree.y);
        // Izdaleka su stabla premala da bi se prepoznala, pa se ne crtaju.
        if (x < -r * 2 || x > w + r * 2 || y < -r * 2 || y > h + r * 2 || r < 7) continue;
        const swayX = sway ? Math.sin(now * 0.0008 + tree.x) * r * 0.04 : 0;
        ctx.fillStyle = SCENE_COLORS.shadow;
        ctx.beginPath();
        ctx.ellipse(x + r * 0.25, y + r * 0.35, r, r * 0.55, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = seasonColors.treeShade;
        ctx.beginPath();
        ctx.arc(x + swayX, y, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = seasonColors.tree;
        ctx.beginPath();
        ctx.arc(x + swayX - r * 0.12, y - r * 0.12, r * 0.82, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = SCENE_COLORS.treeHighlight;
        ctx.beginPath();
        ctx.arc(x + swayX - r * 0.32, y - r * 0.32, r * 0.42, 0, Math.PI * 2);
        ctx.fill();
        if (season === "zima") {
          ctx.fillStyle = SCENE_COLORS.snowCap;
          ctx.beginPath();
          ctx.arc(x + swayX - r * 0.3, y - r * 0.3, r * 0.4, 0, Math.PI * 2);
          ctx.arc(x + swayX + r * 0.32, y + r * 0.1, r * 0.22, 0, Math.PI * 2);
          ctx.fill();
        }
        if (seasonColors.blossom) {
          ctx.fillStyle = seasonColors.blossom;
          for (let k = 0; k < 6; k++) {
            ctx.beginPath();
            ctx.arc(x + swayX + Math.cos(k * 1.7 + tree.x) * r * 0.55, y + Math.sin(k * 2.3 + tree.y) * r * 0.55, r * 0.11, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }

      const px = FLOWER_SIZE * v.scale;

      // Trava izbliza: kratke vlati na stalnim mjestima.
      if (px >= 9) {
        ctx.strokeStyle = seasonColors.tuft;
        ctx.lineWidth = Math.max(1, v.scale * 1.2);
        ctx.lineCap = "round";
        const cx0 = Math.floor(left / TUFT_CELL);
        const cx1 = Math.floor(right / TUFT_CELL);
        const cy0 = Math.max(Math.floor(top / TUFT_CELL), Math.floor(horizonWorld / TUFT_CELL) + 1);
        const cy1 = Math.floor(bottom / TUFT_CELL);
        ctx.beginPath();
        for (let gx = cx0; gx <= cx1; gx++) {
          for (let gy = cy0; gy <= cy1; gy++) {
            const seed = gx * 73856093 + gy * 19349663;
            const x = sx((gx + hash(seed)) * TUFT_CELL);
            const y = sy((gy + hash(seed + 1)) * TUFT_CELL);
            // Tri savijene vlati različite visine; izdaleka se stapaju u teksturu trave.
            const blade = (4.5 + hash(seed + 2) * 3) * v.scale;
            const spread = blade * 0.18;
            ctx.moveTo(x - spread, y);
            ctx.quadraticCurveTo(x - spread * 1.4, y - blade * 0.6, x - blade * 0.5, y - blade * 0.85);
            ctx.moveTo(x, y);
            ctx.quadraticCurveTo(x + spread * 0.4, y - blade * 0.7, x + blade * 0.08, y - blade * 1.25);
            ctx.moveTo(x + spread, y);
            ctx.quadraticCurveTo(x + spread * 1.6, y - blade * 0.5, x + blade * 0.55, y - blade * 0.7);
          }
        }
        ctx.stroke();
        if (season === "zima") {
          // Inje: sitne bijele točke na vrhovima vlati.
          ctx.fillStyle = SCENE_COLORS.frost;
          for (let gx = cx0; gx <= cx1; gx++) {
            for (let gy = cy0; gy <= cy1; gy++) {
              const seed = gx * 73856093 + gy * 19349663;
              const blade = (4.5 + hash(seed + 2) * 3) * v.scale;
              ctx.beginPath();
              ctx.arc(sx((gx + hash(seed)) * TUFT_CELL) + blade * 0.08, sy((gy + hash(seed + 1)) * TUFT_CELL) - blade * 1.25, Math.max(0.8, v.scale * 1.1), 0, Math.PI * 2);
              ctx.fill();
            }
          }
        }
      }

      // Vidljivi cvjetovi.
      const pad = FLOWER_SIZE * 2;
      const x0 = Math.floor((left - pad) / CELL);
      const x1 = Math.floor((right + pad) / CELL);
      const y0 = Math.floor((top - pad) / CELL);
      const y1 = Math.floor((bottom + pad) / CELL);
      const visible: Flower[] = [];
      for (let gx = x0; gx <= x1; gx++) {
        for (let gy = y0; gy <= y1; gy++) {
          const list = grid.get(`${gx}:${gy}`);
          if (list) visible.push(...list);
        }
      }
      visible.sort((a, b) => a.y - b.y);

      const fpx = Math.max(px, minFlowerPx(flowers.length));
      const showNames = fpx >= 30 || flowers.length < 40;
      // Imena se crtaju tek nakon svih cvjetova: niži cvijet inače glavom prekrije ime cvijeta iznad sebe.
      const labels: Array<{ text: string; x: number; y: number; half: number; rank: number; alpha: number }> = [];
      const fontSize = nameFontSize(fpx);
      ctx.font = `700 ${fontSize}px ${fontFamily.current}`;
      if (nameWidths.font !== ctx.font) nameWidths = { font: ctx.font, half: new Map() };
      const addLabel = (f: Flower, x: number, y: number, rank: number) => {
        let half = nameWidths.half.get(f.name);
        if (half === undefined) {
          half = ctx.measureText(f.name).width / 2 + 2;
          nameWidths.half.set(f.name, half);
        }
        labels.push({ text: f.name, x, y, half, rank, alpha: ctx.globalAlpha });
      };
      for (const f of visible) {
        const cx = sx(f.x);
        const cy = sy(f.y);
        const isMine = mineNumbers.has(f.number);
        const isSelected = selected?.number === f.number;
        ctx.globalAlpha = matches(f) ? 1 : 0.14;
        if (fpx < 5) {
          // Izdaleka: točkica u boji cvijeta.
          ctx.fillStyle = f.petal === "bijela" ? SCENE_COLORS.label : PETAL_COLORS[f.petal];
          const r = Math.max(1.2, fpx * 0.35) * (isMine || isSelected ? 2.2 : 1);
          ctx.beginPath();
          ctx.arc(cx, cy, r, 0, Math.PI * 2);
          ctx.fill();
          if (isMine || isSelected) {
            ctx.strokeStyle = SCENE_COLORS.mineRing;
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(cx, cy, r + 4, 0, Math.PI * 2);
            ctx.stroke();
          }
          continue;
        }
        // Novi trag procvjeta: raste iz zemlje nešto više od sekunde.
        const growth = bloom.current && bloom.current.number === f.number ? Math.max(0, Math.min(1, (now - bloom.current.start) / 1200)) : 1;
        const grow = 1 - (1 - growth) ** 3;
        if (f.zone === "ptice") {
          // Ptica dobiva pero uz trag nožice.
          ctx.save();
          ctx.translate(cx, cy);
          ctx.rotate(((f.number % 7) - 3) * 0.18 + (sway ? Math.sin(now * 0.0016 + f.number) * 0.06 : 0));
          ctx.fillStyle = SCENE_COLORS.feather;
          ctx.beginPath();
          ctx.ellipse(0, -fpx * 0.4 * grow, Math.max(0.5, fpx * 0.22 * grow), Math.max(0.5, fpx * 0.55 * grow), 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = SCENE_COLORS.featherShaft;
          ctx.lineWidth = Math.max(1, fpx * 0.04);
          ctx.beginPath();
          ctx.moveTo(0, fpx * 0.12);
          ctx.lineTo(0, -fpx * 0.95 * grow);
          ctx.stroke();
          ctx.restore();
          if (f.slug) {
            // Ptica sa spomenom: dva lista uz dno pera.
            ctx.fillStyle = SCENE_COLORS.leaf;
            for (const side of [-1, 1]) {
              ctx.beginPath();
              ctx.ellipse(cx + side * fpx * 0.16 * grow, cy - fpx * 0.02, Math.max(0.5, fpx * 0.17 * grow), Math.max(0.5, fpx * 0.075 * grow), side * -0.5, 0, Math.PI * 2);
              ctx.fill();
            }
          }
          if (showNames || isMine || isSelected) addLabel(f, cx, cy + 3, isSelected ? 0 : isMine ? 1 : matches(f) ? 2 : 3);
          continue;
        }
        const r = fpx * 0.32 * grow;
        const stem = fpx * 0.9 * grow;
        const lean = sway ? Math.sin(now * 0.0016 + f.number * 1.7 + f.x * 0.002) * fpx * 0.09 : 0;
        const headX = cx + lean;
        const headY = cy - stem;
        if (isMine || isSelected) {
          const glow = ctx.createRadialGradient(headX, headY, 0, headX, headY, Math.max(1, r * 5));
          glow.addColorStop(0, SCENE_COLORS.glow);
          glow.addColorStop(1, "rgba(255,255,255,0)");
          ctx.fillStyle = glow;
          ctx.beginPath();
          ctx.arc(headX, headY, Math.max(1, r * 5), 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.strokeStyle = SCENE_COLORS.stem;
        ctx.lineWidth = Math.max(1, fpx * 0.07);
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.quadraticCurveTo(cx + r * 0.3 + lean * 0.3, cy - stem * 0.5, headX, headY);
        ctx.stroke();
        if (f.slug) {
          // Cvijet sa spomenom: dva lista na stabljici. Jedina razlika u obliku, ista za besplatne i plaćene.
          ctx.fillStyle = SCENE_COLORS.leaf;
          const leafX = cx + r * 0.14 + lean * 0.15;
          const leafY = cy - stem * 0.42;
          for (const side of [-1, 1]) {
            ctx.beginPath();
            ctx.ellipse(leafX + side * fpx * 0.17 * grow, leafY - fpx * 0.05 * grow, Math.max(0.5, fpx * 0.19 * grow), Math.max(0.5, fpx * 0.085 * grow), side * -0.55, 0, Math.PI * 2);
            ctx.fill();
          }
        }
        ctx.fillStyle = PETAL_COLORS[f.petal];
        const turn = (f.number * 0.7) % (Math.PI * 2);
        for (let k = 0; k < 5; k++) {
          const a = turn + (k / 5) * Math.PI * 2;
          ctx.beginPath();
          ctx.arc(headX + Math.cos(a) * r * 0.78, headY + Math.sin(a) * r * 0.78, r * 0.62, 0, Math.PI * 2);
          ctx.fill();
          if (f.petal === "bijela") {
            ctx.strokeStyle = SCENE_COLORS.outline;
            ctx.lineWidth = 1;
            ctx.stroke();
          }
        }
        ctx.fillStyle = SPECIES_COLORS[f.species];
        ctx.beginPath();
        ctx.arc(headX, headY, r * 0.48, 0, Math.PI * 2);
        ctx.fill();
        if (isMine) {
          ctx.strokeStyle = SCENE_COLORS.mineRing;
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.arc(headX, headY, r * 1.75, 0, Math.PI * 2);
          ctx.stroke();
        }
        if (showNames || isMine || isSelected) addLabel(f, cx, cy + 3, isSelected ? 0 : isMine ? 1 : matches(f) ? 2 : 3);
      }
      ctx.save();
      ctx.font = `700 ${fontSize}px ${fontFamily.current}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "top";
      ctx.lineWidth = 4;
      ctx.lineJoin = "round";
      ctx.strokeStyle = SCENE_COLORS.labelHalo;
      ctx.fillStyle = SCENE_COLORS.label;
      for (const label of pickLabels(labels, fontSize + 2)) {
        ctx.globalAlpha = label.alpha;
        ctx.strokeText(label.text, label.x, label.y);
        ctx.fillText(label.text, label.x, label.y);
      }
      ctx.restore();
      ctx.globalAlpha = 1;

      // Nazivi svjetova kad je prikazan cijeli krajolik.
      if (FLOWER_SIZE * v.scale < 9) {
        ctx.font = `700 ${Math.round(Math.max(12, Math.min(15, 6 + v.scale * 40)))}px ${fontFamily.current}`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        const placed: Array<{ x0: number; x1: number; y0: number; y1: number }> = [];
        for (const zone of shownZones) {
          // Naziv stoji uz prvi otisak, na vanjskoj strani, gdje trag ne ide: psi lijevo, mačke desno.
          const first = printFrame(zone, 0);
          const label = t.zones[zone].name;
          const width = ctx.measureText(label).width + 20;
          const reach = printRadius(zone) * 0.75 * v.scale;
          const side = zone === "psi" || zone === "ostali" ? -1 : zone === "ptice" ? 0 : 1;
          // Naziv ostaje unutar zaslona i kad je otisak uz rub.
          const lx = Math.min(w - 12 - width / 2, Math.max(12 + width / 2, sx(first.x) + side * (reach + width / 2)));
          const ly = sy(first.y) + (side === 0 ? reach + 16 : 0);
          // Naziv koji bi prekrio drugi se ne crta; psi i mačke imaju prednost jer su prvi na popisu.
          const box = { x0: lx - width / 2 - 4, x1: lx + width / 2 + 4, y0: ly - 17, y1: ly + 17 };
          if (placed.some((b) => box.x0 < b.x1 && box.x1 > b.x0 && box.y0 < b.y1 && box.y1 > b.y0)) continue;
          placed.push(box);
          ctx.fillStyle = SCENE_COLORS.zoneLabelBg;
          ctx.beginPath();
          ctx.roundRect(lx - width / 2, ly - 13, width, 26, 13);
          ctx.fill();
          ctx.fillStyle = SCENE_COLORS.label;
          ctx.fillText(label, lx, ly + 1);
        }
      }

      // Blago zatamnjeni rubovi: pogled je kao kroz prozor na veći prostor.
      const vignette = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.42, w / 2, h / 2, Math.max(w, h) * 0.78);
      vignette.addColorStop(0, "rgba(51,36,43,0)");
      vignette.addColorStop(1, SCENE_COLORS.vignette);
      ctx.fillStyle = vignette;
      ctx.fillRect(0, 0, w, h);
    };

    // Čestice godišnjeg doba u prostoru zaslona: snijeg, latice, lišće ili poneki leptir.
    const drawParticles = (now: number) => {
      const { w, h, dpr } = size.current;
      main.setTransform(dpr, 0, 0, dpr, 0, 0);
      const count = season === "ljeto" ? 6 : season === "proljece" ? 18 : season === "jesen" ? 22 : 44;
      const t = now / 1000;
      for (let k = 0; k < count; k++) {
        const speed = 0.3 + hash(k * 7) * 0.7;
        const baseX = hash(k * 3) * w;
        if (season === "ljeto") {
          const x = baseX + Math.sin(t * 0.6 + k) * 60;
          const y = hash(k * 5) * h * 0.8 + Math.cos(t * 0.45 + k * 2) * 40;
          const flap = Math.abs(Math.sin(t * 9 + k));
          main.fillStyle = k % 2 ? seasonColors.particle : seasonColors.particleAlt;
          main.beginPath();
          main.ellipse(x - 3, y, 4 * flap + 1, 3, -0.4, 0, Math.PI * 2);
          main.ellipse(x + 3, y, 4 * flap + 1, 3, 0.4, 0, Math.PI * 2);
          main.fill();
          continue;
        }
        const fall = season === "zima" ? 0.05 : 0.035;
        const y = ((hash(k * 5) + t * speed * fall) % 1) * (h + 20) - 10;
        const x = baseX + Math.sin(t * speed + k) * 18;
        main.fillStyle = k % 3 ? seasonColors.particle : seasonColors.particleAlt;
        main.beginPath();
        if (season === "zima") main.arc(x, y, 1.2 + speed * 1.6, 0, Math.PI * 2);
        else main.ellipse(x, y, season === "jesen" ? 4.5 : 3.2, season === "jesen" ? 2.4 : 2, t * speed + k, 0, Math.PI * 2);
        main.fill();
      }
    };

    // Mini-karta: cijeli trag i okvir trenutnog pogleda.
    const drawMinimap = () => {
      const mini = minimapRef.current;
      if (!mini || mini.clientWidth === 0) return;
      const mctx = mini.getContext("2d");
      if (!mctx) return;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const mw = mini.clientWidth;
      const mh = mini.clientHeight;
      if (mini.width !== Math.round(mw * dpr)) {
        mini.width = Math.round(mw * dpr);
        mini.height = Math.round(mh * dpr);
      }
      mctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const m = Math.min(mw / (bounds.maxX - bounds.minX), mh / (bounds.maxY - bounds.minY)) * 0.9;
      const ox = mw / 2 - ((bounds.minX + bounds.maxX) / 2) * m;
      const oy = mh / 2 - ((bounds.minY + bounds.maxY) / 2) * m;
      minimapTransform.current = { m, ox, oy };
      mctx.clearRect(0, 0, mw, mh);
      mctx.fillStyle = SCENE_COLORS.minimapBg;
      mctx.beginPath();
      mctx.roundRect(0, 0, mw, mh, 16);
      mctx.fill();
      for (const print of prints) {
        mctx.fillStyle = print.empty ? SCENE_COLORS.minimapPaw : SCENE_COLORS.minimapPawFull;
        for (const outline of print.pads) {
          mctx.beginPath();
          outline.forEach((point, index) => (index % 4 === 0 ? (index === 0 ? mctx.moveTo(ox + point.x * m, oy + point.y * m) : mctx.lineTo(ox + point.x * m, oy + point.y * m)) : null));
          mctx.closePath();
          mctx.fill();
        }
      }
      mctx.fillStyle = SCENE_COLORS.mineRing;
      for (const number of mineNumbers) {
        const f = byNumber.get(number);
        if (!f) continue;
        mctx.beginPath();
        mctx.arc(ox + f.x * m, oy + f.y * m, 3.5, 0, Math.PI * 2);
        mctx.fill();
      }
      const { w, h } = size.current;
      const v = view.current;
      mctx.strokeStyle = SCENE_COLORS.minimapView;
      mctx.lineWidth = 2;
      mctx.strokeRect(ox + (v.x - w / 2 / v.scale) * m, oy + (v.y - h / 2 / v.scale) * m, (w / v.scale) * m, (h / v.scale) * m);
    };

    let lastAnimated = 0;
    let lastCaption = 0;
    let lastTime = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(100, now - lastTime);
      lastTime = now;
      const target = fly.current;
      if (target) {
        const v = view.current;
        const k = reduced ? 1 : 0.14;
        v.x += (target.x - v.x) * k;
        v.y += (target.y - v.y) * k;
        v.scale += (target.scale - v.scale) * k;
        clamp();
        if (Math.abs(target.x - v.x) < 0.5 && Math.abs(target.y - v.y) < 0.5 && Math.abs(target.scale - v.scale) < 0.002) {
          fly.current = null;
        }
      }
      // Šetnja tragom: pogled polako slijedi put kroz jastučiće, od prvog otiska do zadnjeg.
      const w8 = walk.current;
      if (w8) {
        fly.current = null;
        w8.distance += (dt / 1000) * (reduced ? 0 : 210);
        if (reduced && now - w8.lastStep > 2500) {
          w8.lastStep = now;
          w8.distance += 600;
        }
        let rest = w8.distance;
        let point = w8.path[w8.path.length - 1];
        for (let i = 1; i < w8.path.length; i++) {
          const a = w8.path[i - 1];
          const b = w8.path[i];
          const len = Math.hypot(b.x - a.x, b.y - a.y);
          if (rest <= len) {
            point = { x: a.x + ((b.x - a.x) * rest) / len, y: a.y + ((b.y - a.y) * rest) / len };
            break;
          }
          rest -= len;
        }
        const v = view.current;
        v.x = point.x;
        v.y = point.y;
        v.scale += (1.25 - v.scale) * 0.08;
        clamp();
        if (now - lastCaption > 700) {
          lastCaption = now;
          const near = (flowers ?? [])
            .map((f) => ({ name: f.name, d: Math.hypot(f.x - v.x, f.y - v.y) }))
            .filter((item) => item.d < 260)
            .sort((a, b) => a.d - b.d)
            .slice(0, 3)
            .map((item) => item.name);
          setWalkCaption((previous) => (previous === near.join(", ") ? previous : near.join(", ")));
        }
        if (w8.distance >= w8.total) {
          walk.current = null;
          setWalking(false);
          setWalkCaption("");
        }
      }
      const zoomed = view.current.scale > minScale() * 1.6;
      if (zoomed !== zoomedRef.current) {
        zoomedRef.current = zoomed;
        setZoomedIn(zoomed);
      }
      const sway = !reduced && FLOWER_SIZE * view.current.scale >= 12;
      const blooming = bloom.current !== null && now - bloom.current.start < 1300;
      const animate = !reduced && now - lastAnimated >= 33;
      const redrawScene = dirty.current || ((sway || blooming) && animate) || walk.current !== null;
      if (redrawScene) {
        dirty.current = false;
        const { w, h, dpr } = size.current;
        if (sceneCanvas.width !== Math.round(w * dpr) || sceneCanvas.height !== Math.round(h * dpr)) {
          sceneCanvas.width = Math.round(w * dpr);
          sceneCanvas.height = Math.round(h * dpr);
        }
        drawScene(sceneCtx, now, sway);
        drawMinimap();
      }
      if (redrawScene || animate) {
        lastAnimated = now;
        main.setTransform(1, 0, 0, 1, 0, 0);
        main.clearRect(0, 0, canvas.width, canvas.height);
        main.drawImage(sceneCanvas, 0, 0);
        if (!reduced) drawParticles(now);
      }
      frame = window.requestAnimationFrame(tick);
    };
    dirty.current = true;
    frame = window.requestAnimationFrame(tick);
    return () => {
      window.cancelAnimationFrame(frame);
      window.clearInterval(phaseTimer);
    };
  }, [flowers, grid, bounds, prints, trees, shownZones, mineNumbers, selected, clamp, filter, byNumber, minScale, onScreen]);

  // Kartica prati odabrani cvijet.
  useEffect(() => {
    if (!selected) {
      return;
    }
    let frame = 0;
    const follow = () => {
      const { w, h } = size.current;
      const v = view.current;
      const x = (selected.x - v.x) * v.scale + w / 2;
      const y = (selected.y - v.y) * v.scale + h / 2;
      const { left, top } = cardPlace({
        x,
        y,
        head: FLOWER_SIZE * v.scale * 1.6,
        label: Math.max(28, selected.name.length * nameFontSize(FLOWER_SIZE * v.scale) * 0.3),
        cardW: Math.min(300, w - 24),
        // Dok se kartica prvi put ne nacrta, vrijedi okvirna visina.
        cardH: cardRef.current?.offsetHeight ?? 300,
        w,
        h,
      });
      setCardPos((previous) => (previous && Math.abs(previous.left - left) < 0.5 && Math.abs(previous.top - top) < 0.5 ? previous : { left, top }));
      frame = window.requestAnimationFrame(follow);
    };
    frame = window.requestAnimationFrame(follow);
    return () => window.cancelAnimationFrame(frame);
  }, [selected]);

  useEffect(() => {
    const onPop = () => {
      if (pushedFull.current) {
        pushedFull.current = false;
        leaveFull();
      }
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [leaveFull]);

  useEffect(() => {
    if (!full) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const timer = window.setTimeout(() => {
      const target = pendingFocus.current;
      pendingFocus.current = null;
      if (target) focus(target);
      else if (!walk.current) fly.current = home();
    }, 60);
    return () => {
      document.body.style.overflow = previous;
      window.clearTimeout(timer);
    };
  }, [full, focus, home]);

  // Tipka Escape zasebno: otvaranje i zatvaranje obrasca ne smije ponoviti ulazni let iznad.
  useEffect(() => {
    if (!full || claimOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !shareOpen()) exitFull();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [full, claimOpen, exitFull]);

  // Pomicanje, zumiranje i dodir.
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const gesture = useRef<{ x: number; y: number; vx: number; vy: number; moved: boolean; pinch: number; scale: number } | null>(null);
  const lastTap = useRef(0);
  const hintTimer = useRef(0);

  // Kratka uputa kad netko nad livadom u stranici okrene kotačić ili povuče jednim prstom.
  const showHint = useCallback((key: keyof typeof t.hints) => {
    window.clearTimeout(hintTimer.current);
    // Kotačić javlja i desetke događaja u sekundi: dok uputa stoji, stanje ostaje isto i ništa se ne crta iznova.
    setHint((current) => (current?.shown && current.key === key ? current : { key, shown: true }));
    hintTimer.current = window.setTimeout(() => setHint((current) => current && { ...current, shown: false }), 1600);
  }, []);
  useEffect(() => () => window.clearTimeout(hintTimer.current), []);

  const chooseFilter = (key: Filter) => {
    setFilter(key);
    stopWalk();
    if (key === "all" || key === "spomen") {
      showAll();
      return;
    }
    // Filtar vrste vodi u njezin svijet: pogled obuhvati sve otiske tog svijeta.
    const zone = filterZone(key);
    const own = prints.filter((print) => print.zone === zone);
    if (own.length === 0) return;
    const r = printRadius(zone);
    const minX = Math.min(...own.map((p) => p.frame.x)) - r;
    const maxX = Math.max(...own.map((p) => p.frame.x)) + r;
    const minY = Math.min(...own.map((p) => p.frame.y)) - r;
    const maxY = Math.max(...own.map((p) => p.frame.y)) + r;
    const { w, h } = size.current;
    fly.current = {
      x: (minX + maxX) / 2,
      y: (minY + maxY) / 2,
      scale: Math.min(MAX_SCALE, Math.max(minScale(), Math.min(w / (maxX - minX), h / (maxY - minY)) * 0.9)),
    };
  };

  const startWalk = () => {
    // Put kroz jastučiće svih otisaka koji imaju cvjetove: veliki jastučić, pa prsti slijeva nadesno.
    const path: Array<{ x: number; y: number }> = [];
    for (const print of prints.filter((item) => item.zone === focusZone)) {
      if (print.empty && path.length > 0) break;
      for (const outline of print.pads) {
        const cx = outline.reduce((sum, point) => sum + point.x, 0) / outline.length;
        const cy = outline.reduce((sum, point) => sum + point.y, 0) / outline.length;
        path.push({ x: cx, y: cy });
      }
    }
    let total = 0;
    for (let i = 1; i < path.length; i++) total += Math.hypot(path[i].x - path[i - 1].x, path[i].y - path[i - 1].y);
    if (path.length < 2) return;
    setSelected(null);
    if (!interactive) enterFull(null);
    walk.current = { path, total, distance: 0, lastStep: 0 };
    setWalking(true);
  };

  const onMinimap = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const { m, ox, oy } = minimapTransform.current;
    const x = (event.nativeEvent.offsetX - ox) / m;
    const y = (event.nativeEvent.offsetY - oy) / m;
    stopWalk();
    fly.current = { x, y, scale: Math.max(view.current.scale, minScale() * 2.5) };
  };

  const zoomAt = useCallback(
    (sx: number, sy: number, factor: number) => {
      const v = view.current;
      const { w, h } = size.current;
      const wx = (sx - w / 2) / v.scale + v.x;
      const wy = (sy - h / 2) / v.scale + v.y;
      fly.current = null;
      v.scale = Math.min(MAX_SCALE, Math.max(minScale(), v.scale * factor));
      v.x = wx - (sx - w / 2) / v.scale;
      v.y = wy - (sy - h / 2) / v.scale;
      clamp();
    },
    [clamp, minScale],
  );

  const zoomInCenter = useCallback(() => {
    stopWalk();
    zoomAt(size.current.w / 2, size.current.h / 2, 1.5);
  }, [zoomAt, stopWalk]);
  const zoomOutCenter = useCallback(() => {
    stopWalk();
    zoomAt(size.current.w / 2, size.current.h / 2, 1 / 1.5);
  }, [zoomAt, stopWalk]);

  const hitTest = useCallback(
    (sx: number, sy: number): Flower | null => {
      const v = view.current;
      const { w, h } = size.current;
      const wx = (sx - w / 2) / v.scale + v.x;
      const wy = (sy - h / 2) / v.scale + v.y;
      const fpx = Math.max(FLOWER_SIZE * v.scale, minFlowerPx(flowers?.length ?? 0));
      // Zona dodira je najmanje 48 px široka, koliko treba prstu; pogađa se najbliži cvijet.
      const radius = Math.max(FLOWER_SIZE * 0.8, TOUCH_RADIUS / v.scale, (fpx * 0.7) / v.scale);
      let best: Flower | null = null;
      let bestDistance = Infinity;
      const gx = Math.floor(wx / CELL);
      const gy = Math.floor(wy / CELL);
      // Izdaleka zona dodira u jedinicama livade prelazi jednu ćeliju, pa se gleda šire (najviše 6 ćelija).
      const reach = Math.min(6, Math.max(1, Math.ceil((radius + (fpx * 1.5) / v.scale) / CELL)));
      for (let dx = -reach; dx <= reach; dx++) {
        for (let dy = -reach; dy <= reach; dy++) {
          for (const f of grid.get(`${gx + dx}:${gy + dy}`) ?? []) {
            // Cvijet se pogađa od glave (iznad točke sadnje kad je dovoljno velik) do imena ispod stabljike.
            const topY = fpx >= 5 ? f.y - (fpx * 0.9) / v.scale : f.y;
            const bottomY = fpx >= 5 ? f.y + 12 / v.scale : f.y;
            const d = Math.hypot(f.x - wx, Math.min(bottomY, Math.max(topY, wy)) - wy);
            if (d < radius && d < bestDistance) {
              best = f;
              bestDistance = d;
            }
          }
        }
      }
      return best;
    },
    [grid, flowers],
  );

  /** Početak geste od trenutnog pogleda i mjerila; `x` i `y` su prst, a uz dva prsta sredina među njima. */
  const beginGesture = (moved: boolean) => {
    const points = [...pointers.current.values()];
    const [a, b] = points;
    const two = points.length === 2;
    gesture.current =
      points.length === 0
        ? null
        : {
            x: two ? (a.x + b.x) / 2 : points[points.length - 1].x,
            y: two ? (a.y + b.y) / 2 : points[points.length - 1].y,
            vx: view.current.x,
            vy: view.current.y,
            moved,
            pinch: two ? Math.hypot(a.x - b.x, a.y - b.y) : 0,
            scale: view.current.scale,
          };
  };
  /** Jedan prst (ili olovka) nad livadom u stranici pomiče stranicu, ne livadu. */
  const pageOwnsTouch = (event: React.PointerEvent<HTMLCanvasElement>) =>
    embedded && event.pointerType !== "mouse" && pointers.current.size === 1;

  const onPointerDown = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (!interactive) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    pointers.current.set(event.pointerId, { x: event.nativeEvent.offsetX, y: event.nativeEvent.offsetY });
    beginGesture(false);
    // Prst koji samo prolazi niz stranicu ne prekida šetnju ni let.
    if (pageOwnsTouch(event)) return;
    stopWalk();
    fly.current = null;
  };
  const onPointerMove = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (!pointers.current.has(event.pointerId) || !gesture.current) return;
    pointers.current.set(event.pointerId, { x: event.nativeEvent.offsetX, y: event.nativeEvent.offsetY });
    const g = gesture.current;
    const points = [...pointers.current.values()];
    if (points.length === 2 && g.pinch > 0) {
      const distance = Math.hypot(points[0].x - points[1].x, points[0].y - points[1].y);
      const cx = (points[0].x + points[1].x) / 2;
      const cy = (points[0].y + points[1].y) / 2;
      // Pomak sredine među prstima pomiče livadu, a razmak među njima je približava.
      view.current.x -= (cx - g.x) / view.current.scale;
      view.current.y -= (cy - g.y) / view.current.scale;
      g.x = cx;
      g.y = cy;
      const target = g.scale * (distance / g.pinch);
      zoomAt(cx, cy, target / view.current.scale);
      g.moved = true;
      return;
    }
    if (points.length > 1) return;
    const dx = event.nativeEvent.offsetX - g.x;
    const dy = event.nativeEvent.offsetY - g.y;
    if (Math.abs(dx) + Math.abs(dy) > 5) g.moved = true;
    if (g.moved) {
      if (pageOwnsTouch(event)) return;
      view.current.x = g.vx - dx / view.current.scale;
      view.current.y = g.vy - dy / view.current.scale;
      clamp();
    }
  };
  const onPointerUp = (event: React.PointerEvent<HTMLCanvasElement>) => {
    // Prst se briše i kad je livada u međuvremenu postala pregled (natrag, zakretanje): zaostali bi blokirao geste.
    pointers.current.delete(event.pointerId);
    if (!interactive) return;
    const g = gesture.current;
    if (g && !g.moved && pointers.current.size === 0) {
      const x = event.nativeEvent.offsetX;
      const y = event.nativeEvent.offsetY;
      const hit = hitTest(x, y);
      const now = Date.now();
      stopWalk();
      if (hit) {
        focus(hit);
      } else if (now - lastTap.current < 320) {
        zoomAt(x, y, 2);
      } else {
        setSelected(null);
      }
      lastTap.current = now;
    }
    // Prst koji ostane na zaslonu nastavlja od trenutnog pogleda i mjerila; inače pogled odskoči na stanje prije zuma.
    // `moved` ostaje, da se njegovo podizanje ne protumači kao dodir cvijeta.
    beginGesture(true);
  };
  // Preglednik prekida dodir kad njime počne pomicati stranicu; to nikad nije dodir cvijeta.
  const onPointerCancel = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (pageOwnsTouch(event)) showHint("touch");
    pointers.current.delete(event.pointerId);
    beginGesture(true);
  };
  // Na mobitelu je livada u stranici samo pregled: dodir je otvara preko cijelog zaslona. Tek na `click`, jer bi
  // inače isti dodir pritisnuo i gumb koji se u međuvremenu otvorio pod prstom.
  const onCanvasClick = (event: React.MouseEvent<HTMLCanvasElement>) => {
    if (!interactive) enterFull(hitTest(event.nativeEvent.offsetX, event.nativeEvent.offsetY));
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !interactive) return;
    const onWheel = (event: WheelEvent) => {
      // U stranici kotačić pomiče stranicu, a približava tek uz Ctrl ili ⌘ (tako stiže i zum na touchpadu).
      if (embedded && !event.ctrlKey && !event.metaKey) {
        showHint(/Mac/.test(navigator.platform) ? "wheelMac" : "wheel");
        return;
      }
      event.preventDefault();
      stopWalk();
      // Zum prstima na touchpadu stiže kao Ctrl + kotačić, ali u sitnim koracima (100 · ln mjerila), pa mu treba jači omjer.
      const pinch = event.ctrlKey && Math.abs(event.deltaY) < 25;
      zoomAt(event.offsetX, event.offsetY, Math.exp(-event.deltaY * (pinch ? 0.01 : 0.0015)));
    };
    // Dva prsta pripadaju livadi, pa preglednik njima ne smije pomaknuti ni uvećati stranicu.
    const onTouch = (event: TouchEvent) => {
      if (event.targetTouches.length > 1 && event.cancelable) event.preventDefault();
    };
    canvas.addEventListener("wheel", onWheel, { passive: false });
    if (embedded) {
      canvas.addEventListener("touchstart", onTouch, { passive: false });
      canvas.addEventListener("touchmove", onTouch, { passive: false });
    }
    return () => {
      canvas.removeEventListener("wheel", onWheel);
      canvas.removeEventListener("touchstart", onTouch);
      canvas.removeEventListener("touchmove", onTouch);
    };
  }, [zoomAt, flowers, interactive, embedded, stopWalk, showHint]);

  const onKeyDown = (event: React.KeyboardEvent<HTMLCanvasElement>) => {
    stopWalk();
    const step = 80 / view.current.scale;
    const { w, h } = size.current;
    const actions: Record<string, () => void> = {
      ArrowLeft: () => (view.current.x -= step),
      ArrowRight: () => (view.current.x += step),
      ArrowUp: () => (view.current.y -= step),
      ArrowDown: () => (view.current.y += step),
      "+": () => zoomAt(w / 2, h / 2, 1.4),
      "=": () => zoomAt(w / 2, h / 2, 1.4),
      "-": () => zoomAt(w / 2, h / 2, 1 / 1.4),
      Escape: () => setSelected(null),
    };
    const action = actions[event.key];
    if (action) {
      event.preventDefault();
      action();
      clamp();
    }
  };

  // Pretraga po imenu ili broju.
  const results = useMemo(() => {
    const q = query.trim();
    if (!flowers || q === "") return null;
    const number = Number(q.replace(/^#/, "").replace(/\./g, ""));
    if (Number.isInteger(number) && number > 0) {
      const hit = byNumber.get(number);
      return { list: hit ? [hit] : [], total: hit ? 1 : 0 };
    }
    const needle = plainSearch(q);
    const all = flowers.filter((flower) => flower.search.includes(needle));
    return { list: all.slice(0, 8), total: all.length };
  }, [query, flowers, byNumber]);

  // Susjedi odabranog cvijeta: tri najbliža, da se osjeti da nije sam na livadi.
  const neighbours = useMemo(() => {
    if (!selected) return [];
    const gx = Math.floor(selected.x / CELL);
    const gy = Math.floor(selected.y / CELL);
    const near: Array<{ flower: Flower; d: number }> = [];
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        for (const f of grid.get(`${gx + dx}:${gy + dy}`) ?? []) {
          if (f.number !== selected.number) near.push({ flower: f, d: Math.hypot(f.x - selected.x, f.y - selected.y) });
        }
      }
    }
    return near
      .sort((a, b) => a.d - b.d)
      .slice(0, 3)
      .map((item) => item.flower);
  }, [selected, grid]);

  const latest = useMemo(() => [...(flowers ?? [])].sort((a, b) => b.number - a.number).slice(0, 10), [flowers]);

  const realByNumber = useMemo(() => new Map((realFlowers ?? []).map((flower) => [flower.number, flower])), [realFlowers]);
  const myLatest = [...mine].reverse().map((number) => realByNumber.get(number)).find(Boolean);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 3500);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const startDemo = () => {
    stopWalk();
    setSelected(null);
    setQuery("");
    wantOverview.current = true;
    setDemo(true);
    if (window.matchMedia(SMALL_SCREEN).matches) enterFull(null);
  };
  const stopDemo = () => {
    stopWalk();
    setSelected(null);
    setQuery("");
    wantOverview.current = true;
    setDemo(false);
  };
  const openClaim = (name = "") => {
    if (demo) stopDemo();
    stopWalk();
    setQuery("");
    setClaim({ name });
  };

  const count = flowers?.length ?? 0;
  const focusZone = filterZone(filter);
  // Novi cvjetovi u zadnjih sedam dana; prikazuje se tek iznad praga, da malen broj ne izgleda kao prazna livada.
  const weekNew = useMemo(() => newInLastWeek((realFlowers ?? []).map((flower) => flower.day)), [realFlowers]);
  const selectedIsMine = selected ? mineNumbers.has(selected.number) : false;
  // Spomen na kartici: poznat tek kad stigne odgovor; null znači da spomen više nije javan, pa se veza ne nudi.
  const selectedInfo = selected && memorialInfo?.number === selected.number ? memorialInfo.info : undefined;
  const selectedHasMemorial = Boolean(selected?.slug) && selectedInfo !== null && !demo;
  const selectedYears = selectedInfo
    ? [formatPetDate(selectedInfo.birthDate, "year"), formatPetDate(selectedInfo.deathDate, "year")].filter(Boolean).join(" – ")
    : "";
  const freshLabel = (flower: Flower) => (demo || flower.fresh === 0 ? null : flower.fresh === 1 ? t.fresh.today : t.fresh.yesterday);
  // Na mobitelu je kartica cvijeta ladica pri dnu; dok je otvorena, gumbi pri dnu joj ustupaju mjesto.
  const sheetOpen = Boolean(selected) && small && interactive;
  // Ime iz pretrage kojeg nema na livadi (a nije broj) može odmah postati novi cvijet.
  const searchName = query.trim();
  const canLeaveSearched = !demo && searchName !== "" && !/^#?[\d.]+$/.test(searchName);

  const searchBox: ReactNode = (
    <div className="relative min-w-0 flex-1">
      <label htmlFor="livada-trazi" className="sr-only">
        {t.search.label}
      </label>
      <input
        ref={searchInput}
        id="livada-trazi"
        type="search"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        onFocus={() => {
          if (interactive) return;
          wantSearchFocus.current = true;
          enterFull(null);
        }}
        placeholder={t.search.placeholder}
        autoComplete="off"
        className="min-h-12 w-full rounded-full border-2 border-line bg-white px-5 text-[16px] text-plum"
      />
      {results ? (
        <div className="absolute inset-x-0 top-full z-30 mt-2 flex flex-col gap-1 rounded-3xl bg-white p-2 shadow-[0_18px_40px_-18px_rgba(51,36,43,0.55)]">
          {results.list.length === 0 ? (
            <>
              <p className="px-3 py-2 text-[15px] text-plum-soft">{t.search.none}</p>
              {canLeaveSearched ? (
                <button
                  type="button"
                  onClick={() => openClaim([...searchName.replace(/\s+/g, " ").trim()].slice(0, 30).join(""))}
                  className="min-h-11 cursor-pointer rounded-2xl bg-terracotta px-4 text-left text-[15px] font-bold text-white [overflow-wrap:anywhere] hover:bg-terracotta-deep"
                >
                  {fill(t.search.leave, { name: searchName.slice(0, 30) })}
                </button>
              ) : null}
            </>
          ) : (
            results.list.map((flower) => (
              <button
                key={flower.number}
                type="button"
                onClick={() => {
                  setQuery("");
                  if (!interactive) enterFull(flower);
                  else focus(flower);
                }}
                className="flex min-h-11 cursor-pointer items-center justify-between gap-3 rounded-2xl px-3 text-left hover:bg-butter"
              >
                <span className="flex items-center gap-2 font-bold">
                  <span className="size-3 rounded-full" style={{ background: PETAL_COLORS[flower.petal] }} aria-hidden="true" />
                  {flower.name}
                </span>
                <span className="text-sm text-plum-soft">
                  {t.species[flower.species]} · {fill(t.card.number, { number: flower.number.toLocaleString("hr-HR") })}
                </span>
              </button>
            ))
          )}
          {results.total > results.list.length ? (
            <p className="px-3 pb-1 text-[13px] text-plum-soft">{fill(t.search.more, { shown: results.list.length, total: results.total })}</p>
          ) : null}
        </div>
      ) : null}
    </div>
  );

  const myButton = myLatest ? (
    <button
      type="button"
      onClick={() => (interactive ? focus(myLatest) : enterFull(myLatest))}
      className="min-h-12 shrink-0 cursor-pointer rounded-full border-2 border-teal bg-mint px-5 font-bold text-teal-deep"
    >
      {fill(t.myTrail, { name: myLatest.name })}
    </button>
  ) : null;

  const roundButton = "flex size-11 cursor-pointer items-center justify-center rounded-full bg-white/90 text-2xl font-bold text-plum";

  return (
    <section aria-labelledby="velika-livada" className="flex flex-col gap-4">
      <h2 id="velika-livada" className="font-display text-2xl font-extrabold leading-tight sm:text-3xl">
        {t.title}
      </h2>

      {!full ? (
        <div className="flex flex-col gap-2 sm:flex-row sm:items-start">
          {searchBox}
          {myButton}
        </div>
      ) : null}

      <div
        className={
          full
            ? "fixed inset-0 z-50 bg-butter"
            : "relative overflow-hidden rounded-[28px] bg-butter shadow-[0_18px_40px_-24px_rgba(51,36,43,0.5)]"
        }
      >
        <canvas
          ref={canvasRef}
          tabIndex={0}
          aria-label={t.canvasLabel}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerCancel}
          onClick={onCanvasClick}
          onKeyDown={onKeyDown}
          className={`block w-full font-sans outline-none focus-visible:ring-4 focus-visible:ring-teal ${
            full ? "h-dvh" : "h-[52svh] sm:h-[min(70vh,620px)]"
          } ${full ? "cursor-grab touch-none" : interactive ? "cursor-grab touch-pan-x touch-pan-y" : "cursor-pointer touch-pan-y"}`}
        />
        {!flowers ? (
          <p className="absolute inset-0 flex items-center justify-center p-6 text-center font-semibold text-plum-soft" role="status">
            {failed ? t.loadError : t.loading}
          </p>
        ) : null}
        {missing !== null && !demo ? (
          <p role="status" className="absolute inset-x-3 top-32 z-10 mx-auto max-w-sm rounded-2xl bg-white/95 p-3 text-center text-[15px] font-semibold">
            {fill(t.missingTrail, { number: missing })}
            <button type="button" onClick={() => setMissing(null)} className="ml-2 min-h-11 font-bold text-teal underline">
              {t.card.close}
            </button>
          </p>
        ) : null}

        <div className="pointer-events-none absolute inset-x-3 top-3 flex flex-col gap-2">
          {full ? (
            <div className="pointer-events-auto flex items-start gap-2">
              {searchBox}
              <button type="button" onClick={exitFull} className="min-h-12 shrink-0 cursor-pointer rounded-full bg-plum px-5 font-bold text-white">
                {t.full.close}
              </button>
            </div>
          ) : null}
          {demo ? (
            <p className="pointer-events-auto flex flex-wrap items-center gap-x-2 self-start rounded-2xl bg-plum px-3.5 py-1 text-[13px] font-semibold text-white">
              {fill(t.demo.banner, { count: t.demo.count.toLocaleString("hr-HR") })}
              <button type="button" onClick={stopDemo} className="min-h-11 cursor-pointer font-bold text-butter underline underline-offset-4">
                {t.demo.exitShort}
              </button>
            </p>
          ) : null}
          {flowers ? (
            <p className="pointer-events-auto self-start rounded-full bg-white/90 px-3.5 py-1.5 text-[13px] font-bold">
              {fill(t.count, { count: count.toLocaleString("hr-HR") })}
              {!demo && weekNew >= WEEK_THRESHOLD ? (
                <span className="font-semibold text-plum-soft">
                  {" · "}
                  {fill(t.weekNew, { count: weekNew.toLocaleString("hr-HR") })}
                </span>
              ) : null}
            </p>
          ) : null}
          {interactive && flowers && count > 0 ? (
            <div className="pointer-events-auto -mx-3 flex gap-1.5 overflow-x-auto px-3 pb-1 [scrollbar-width:none]" role="group" aria-label={t.filtersLabel}>
              <button
                type="button"
                onClick={() => (walking ? stopWalk() : startWalk())}
                className="min-h-11 shrink-0 cursor-pointer rounded-full bg-teal px-4 text-[13px] font-bold text-white"
              >
                {walking ? t.walk.stop : t.walk.start}
              </button>
              {FILTERS.filter((key) => key === "all" || key === "spomen" || shownZones.includes(filterZone(key))).map((key) => (
                <button
                  key={key}
                  type="button"
                  aria-pressed={filter === key}
                  onClick={() => chooseFilter(key)}
                  className={`min-h-11 shrink-0 cursor-pointer rounded-full px-3.5 text-[13px] font-bold ${filter === key ? "bg-plum text-white" : "bg-white/90 text-plum"}`}
                >
                  {t.filters[key]}
                </button>
              ))}
            </div>
          ) : null}
        </div>

        {interactive && zoomedIn && !walking && !sheetOpen ? (
          <canvas
            ref={minimapRef}
            role="img"
            aria-label={t.minimap}
            onPointerDown={onMinimap}
            className="absolute bottom-20 left-3 z-10 h-28 w-28 cursor-pointer rounded-2xl shadow-[0_10px_24px_-14px_rgba(51,36,43,0.6)] sm:h-36 sm:w-36"
          />
        ) : null}
        {walking && walkCaption ? (
          <p role="status" className="absolute bottom-20 left-3 right-[68px] z-10 mx-auto max-w-sm rounded-2xl bg-white/95 px-4 py-2 text-center text-[15px] font-semibold">
            {fill(t.walk.passing, { names: walkCaption })}
          </p>
        ) : null}

        {interactive && !sheetOpen ? (
          <div className="absolute bottom-20 right-3 z-10 flex flex-col gap-1.5">
            <button type="button" aria-label={t.zoomIn} onClick={zoomInCenter} className={roundButton}>
              <span aria-hidden="true">+</span>
            </button>
            <button type="button" aria-label={t.zoomOut} onClick={zoomOutCenter} className={roundButton}>
              <span aria-hidden="true">−</span>
            </button>
            <button
              type="button"
              aria-label={t.zoomAll}
              title={t.zoomAll}
              onClick={() => {
                stopWalk();
                showAll();
              }}
              className={roundButton}
            >
              <FitIcon size={20} />
            </button>
          </div>
        ) : null}
        {interactive && !full ? (
          <button
            type="button"
            onClick={() => enterFull(null)}
            className="absolute right-3 top-3 z-10 hidden min-h-11 cursor-pointer rounded-full bg-white/90 px-4 text-sm font-bold text-plum sm:block"
          >
            {t.full.open}
          </button>
        ) : null}

        {!interactive && flowers ? (
          <button
            type="button"
            onClick={() => enterFull(null)}
            className="absolute bottom-20 left-1/2 min-h-11 -translate-x-1/2 cursor-pointer whitespace-nowrap rounded-full bg-white/95 px-4 text-sm font-bold text-plum shadow-[0_12px_24px_-14px_rgba(51,36,43,0.6)]"
          >
            {t.full.tapHint}
          </button>
        ) : null}

        {selected && interactive && (small || cardPos) ? (
          <div
            ref={cardRef}
            role="dialog"
            aria-label={selected.name}
            style={small || !cardPos ? undefined : { left: cardPos.left, top: cardPos.top }}
            className={
              small
                ? "absolute inset-x-0 bottom-0 z-20 flex max-h-[62%] flex-col gap-1.5 overflow-auto rounded-t-[28px] bg-white p-4 pb-[max(1rem,env(safe-area-inset-bottom))] pr-12 shadow-[0_-18px_40px_-18px_rgba(51,36,43,0.55)]"
                : "absolute z-20 flex max-h-[calc(100%-24px)] w-[min(300px,calc(100%-24px))] flex-col gap-1.5 overflow-auto rounded-3xl bg-white p-4 pr-12 shadow-[0_18px_40px_-18px_rgba(51,36,43,0.55)]"
            }
          >
            <button
              type="button"
              aria-label={t.card.close}
              onClick={() => setSelected(null)}
              className="absolute right-1 top-1 flex size-11 cursor-pointer items-center justify-center text-2xl text-plum-soft"
            >
              <span aria-hidden="true">×</span>
            </button>
            {selectedIsMine ? (
              <span className="self-start rounded-full bg-teal px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wide text-white">{t.card.mine}</span>
            ) : null}
            <span className="font-display text-2xl font-extrabold leading-tight [overflow-wrap:anywhere]">{selected.name}</span>
            <span className="text-sm text-plum-soft">
              {t.species[selected.species]} · {fill(t.card.number, { number: selected.number.toLocaleString("hr-HR") })}
            </span>
            <span className="text-sm font-semibold text-teal-deep">{placeLabel(selected)}</span>
            <span className="text-sm text-plum-soft">
              {fill(t.card.added, { date: formatPetDate(selected.day, "day") ?? selected.day })}
              {freshLabel(selected) ? ` · ${freshLabel(selected)}` : ""}
            </span>
            {selectedHasMemorial ? (
              <div className="-mr-8 mt-1 flex items-center gap-3 rounded-2xl bg-butter p-2.5">
                <span className="flex size-16 shrink-0 items-center justify-center overflow-hidden rounded-full bg-mint text-teal">
                  {selectedInfo?.coverPhotoId ? (
                    <img src={photoUrl(selectedInfo.coverPhotoId, "thumb")} alt="" className="size-full object-cover" />
                  ) : (
                    <PawIcon size={28} />
                  )}
                </span>
                <span className="flex min-w-0 flex-col gap-0.5 text-sm">
                  <span className="font-bold">{t.card.withMemorial}</span>
                  {selectedYears ? <span>{selectedYears}</span> : null}
                  {selectedInfo && selectedInfo.candleCount > 0 ? (
                    <span className="inline-flex items-center gap-1 text-plum-soft">
                      <CandleIcon size={16} />
                      {plural(selectedInfo.candleCount, t.card.candles)}
                    </span>
                  ) : null}
                </span>
              </div>
            ) : null}
            {neighbours.length > 0 ? (
              <div className="-mr-8 flex flex-wrap items-center gap-x-1.5 text-sm text-plum-soft">
                <span>{t.card.neighbours}</span>
                {neighbours.map((flower) => (
                  <button
                    key={flower.number}
                    type="button"
                    onClick={() => focus(flower)}
                    className="flex min-h-11 cursor-pointer items-center gap-1.5 rounded-full px-2 font-bold text-teal-deep underline underline-offset-4 [overflow-wrap:anywhere]"
                  >
                    <span className="size-2.5 shrink-0 rounded-full border border-plum/20" style={{ background: PETAL_COLORS[flower.petal] }} aria-hidden="true" />
                    {flower.name}
                  </button>
                ))}
              </div>
            ) : null}
            {!demo ? (
              // Desni rub kartice čuva mjesto gumbu za zatvaranje; niže ga nema, pa redovi idu do ruba i kartica je niža.
              // Na niskom prozoru sadržaj kartice se pomiče, a gumbi ostaju vidljivi pri njezinu dnu.
              <div className={`-mr-8 flex flex-wrap gap-2 ${small ? "mt-2" : "sticky -bottom-4 -mb-4 bg-white pb-4 pt-2"}`}>
                {selectedHasMemorial ? (
                  <Link
                    href={`/spomen/${selected.slug}` as Route}
                    className="inline-flex min-h-11 items-center rounded-full bg-terracotta px-4 text-sm font-bold text-white no-underline hover:bg-terracotta-deep"
                  >
                    {t.card.openMemorial}
                  </Link>
                ) : null}
                {selectedIsMine && !selected.slug ? (
                  // Obična poveznica: ime i vrsta putuju iza znaka #, koji se čita pri učitavanju stranice izrade.
                  <a
                    href={memorialStartHref(selected.name, selected.species)}
                    className="inline-flex min-h-11 items-center rounded-full bg-terracotta px-4 text-sm font-bold text-white no-underline hover:bg-terracotta-deep"
                  >
                    {t.card.makeMemorial}
                  </a>
                ) : null}
                <Link
                  href={`/livada/trag/${selected.number}` as Route}
                  className="inline-flex min-h-11 items-center rounded-full border-2 border-teal bg-mint px-4 text-sm font-bold text-teal-deep no-underline"
                >
                  {t.card.page}
                </Link>
                <ShareSheet
                  path={`/livada/trag/${selected.number}`}
                  title={selected.name}
                  text={fill(share.texts.trail, { name: selected.name })}
                  variant="secondary"
                />
              </div>
            ) : null}
          </div>
        ) : null}

        {hint && embedded ? (
          // Uputa vrijedi samo za kotačić i prste; za čitače zaslona isto piše u opisu livade.
          <p
            aria-hidden="true"
            className={`pointer-events-none absolute inset-x-3 top-1/2 z-10 mx-auto w-fit -translate-y-1/2 rounded-full bg-plum/85 px-5 py-2.5 text-center text-[15px] font-bold text-white transition-opacity duration-300 motion-reduce:transition-none ${hint.shown ? "opacity-100" : "opacity-0"}`}
          >
            {t.hints[hint.key]}
          </p>
        ) : null}

        {toast ? (
          <p role="status" className="absolute left-1/2 top-16 z-30 max-w-[calc(100%-24px)] -translate-x-1/2 rounded-full bg-teal px-5 py-2 text-[15px] font-bold text-white">
            {toast}
          </p>
        ) : null}

        <div className={`absolute inset-x-3 bottom-4 justify-center ${sheetOpen ? "hidden" : "flex"}`}>
          <button
            type="button"
            onClick={() => openClaim()}
            className="min-h-13 cursor-pointer rounded-full bg-terracotta px-6 text-[16px] font-bold text-white shadow-[0_12px_24px_-12px_rgba(168,58,24,0.8)] hover:bg-terracotta-deep"
          >
            {t.claim.open}
          </button>
        </div>

        {claim ? <ClaimSheet initialName={claim.name} onClose={closeClaim} /> : null}
      </div>

      {todayText && !full ? (
        <p className="text-[15px] leading-snug text-plum-soft">
          <span className="font-bold text-plum">{t.today.title}: </span>
          {todayText}
        </p>
      ) : null}

      {!full ? afterCanvas : null}

      {latest.length > 0 && !full ? (
        <div className="flex flex-col gap-2">
          <h3 className="font-display text-xl font-extrabold">{t.latestTitle}</h3>
          <div className="-mx-5 flex gap-2 overflow-x-auto px-5 pb-1 [scrollbar-width:none]">
            {latest.map((flower) => (
              <button
                key={flower.number}
                type="button"
                onClick={() => {
                  if (!interactive) enterFull(flower);
                  else {
                    canvasRef.current?.scrollIntoView({ block: "center", behavior: "smooth" });
                    focus(flower);
                  }
                }}
                className="flex min-h-11 shrink-0 cursor-pointer items-center gap-2 rounded-full border-2 border-line bg-white px-4 text-[15px] font-bold"
              >
                <span className="size-3 rounded-full" style={{ background: PETAL_COLORS[flower.petal] }} aria-hidden="true" />
                {flower.name}
                <span className="font-medium text-plum-soft">{t.species[flower.species]}</span>
                {freshLabel(flower) ? (
                  <span className="rounded-full bg-mint px-2 py-0.5 text-[12px] font-bold text-teal-deep">{freshLabel(flower)}</span>
                ) : null}
              </button>
            ))}
          </div>
        </div>
      ) : null}
      {!full ? (
        <div className="flex flex-col gap-3 pt-2">
          <h3 className="font-display text-xl font-extrabold">{t.explainTitle}</h3>
          <p className="max-w-2xl text-lg leading-relaxed">{t.lead}</p>
          <ul className="grid gap-2.5 sm:grid-cols-3">
            {t.concept.map((item, index) => (
              <li key={item.title} className="flex gap-3 rounded-3xl bg-white p-4">
                <span
                  aria-hidden="true"
                  className="flex size-9 shrink-0 items-center justify-center rounded-full bg-butter font-display text-lg font-extrabold text-terracotta-deep"
                >
                  {index + 1}
                </span>
                <span className="flex flex-col gap-0.5">
                  <span className="font-bold leading-snug">{item.title}</span>
                  <span className="text-[15px] leading-snug text-plum-soft">
                    {fill(item.body, { capacity: PRINT_CAPACITY.toLocaleString("hr-HR") })}
                  </span>
                </span>
              </li>
            ))}
          </ul>
          <div className="flex flex-wrap gap-2">
            {demo ? (
              <button type="button" onClick={stopDemo} className="min-h-11 cursor-pointer font-bold text-teal underline underline-offset-4">
                {t.demo.exit}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  startDemo();
                  canvasRef.current?.scrollIntoView({ block: "center" });
                }}
                className="min-h-11 cursor-pointer font-bold text-teal underline underline-offset-4"
              >
                {t.demoOpen}
              </button>
            )}
          </div>
        </div>
      ) : null}
    </section>
  );
}

function ClaimSheet({ initialName, onClose }: { initialName: string; onClose: () => void }) {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [name, setName] = useState(initialName);
  const [species, setSpecies] = useState<MeadowSpecies>("pas");
  const [petal, setPetal] = useState<MeadowPetal>("terakota");
  const [email, setEmail] = useState("");
  const [consent, setConsent] = useState(false);
  const [newsletter, setNewsletter] = useState(false);
  const [anniversary, setAnniversary] = useState(false);
  const [dedication, setDedication] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [placed, setPlaced] = useState<number | null>(null);
  // „Dan kojeg se sjećaš”: ključ stiže u odgovoru na slanje traga i živi samo u ovom obrascu.
  const [dayKey, setDayKey] = useState<string | null>(null);
  // Poveznica do cvijeta kad e-mail nije otišao; inače je samo u e-mailu.
  const [viewUrl, setViewUrl] = useState<string | null>(null);
  const [rememberDay, setRememberDay] = useState(0);
  const [rememberMonth, setRememberMonth] = useState(0);
  const [rememberState, setRememberState] = useState<"idle" | "saving" | "saved">("idle");
  const [rememberError, setRememberError] = useState<string | null>(null);
  const startedAt = useRef(0);
  const nameInput = useRef<HTMLInputElement>(null);
  const emailInput = useRef<HTMLInputElement>(null);

  // Samo pri otvaranju: vrijeme ispunjavanja i fokus ne smiju se vraćati na početak dok se livada iza obrasca crta.
  useEffect(() => {
    startedAt.current = Date.now();
    nameInput.current?.focus();
  }, []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !shareOpen()) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  useEffect(() => {
    if (step === 2) emailInput.current?.focus();
  }, [step]);

  const next = () => {
    const check = checkFlowerName(name);
    if (!check.ok) {
      setError(t.claim.errors[check.reason]);
      nameInput.current?.focus();
      return;
    }
    setError(null);
    setStep(2);
  };

  const send = async () => {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim())) {
      setError(t.claim.errors.email);
      emailInput.current?.focus();
      return;
    }
    if (!consent) {
      setError(t.claim.errors.consent);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const response = await fetch("/api/livada/tragovi", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          species,
          petal,
          email: email.trim(),
          consent: true,
          newsletter,
          anniversary,
          dedication: dedication.trim(),
          elapsedMs: Date.now() - startedAt.current,
          website: "",
        }),
      });
      const data = (await response.json().catch(() => ({}))) as { status?: string; number?: number; error?: string; dayKey?: string; emailed?: boolean; viewUrl?: string };
      if (response.ok && data.status === "visible" && typeof data.number === "number") {
        rememberMine(data.number);
        setPlaced(data.number);
        setViewUrl(data.emailed === false && typeof data.viewUrl === "string" ? data.viewUrl : null);
        // Bez poslanog e-maila adresa se ne može potvrditi, pa se ne nudi ni dan godišnjeg podsjetnika.
        setDayKey(data.emailed !== false && typeof data.dayKey === "string" ? data.dayKey : null);
        setStep(3);
        trackEvent("meadowTrail", email);
        return;
      }
      const key = data.error && data.error in t.claim.errors ? (data.error as keyof typeof t.claim.errors) : "failed";
      setError(t.claim.errors[key]);
    } catch {
      setError(t.claim.errors.failed);
    } finally {
      setBusy(false);
    }
  };

  const saveDay = async () => {
    if (!placed || !dayKey) return;
    if (rememberMonth < 1 || rememberDay < 1 || rememberDay > daysInRememberMonth(rememberMonth)) {
      setRememberError(t.claim.rememberDay.invalid);
      return;
    }
    setRememberState("saving");
    setRememberError(null);
    try {
      const response = await fetch("/api/livada/dan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ number: placed, key: dayKey, month: rememberMonth, day: rememberDay }),
      });
      if (response.ok) {
        setRememberState("saved");
        return;
      }
      setRememberError(response.status === 400 ? t.claim.rememberDay.invalid : t.claim.rememberDay.failed);
    } catch {
      setRememberError(t.claim.rememberDay.failed);
    }
    setRememberState("idle");
  };

  const steps = (
    <div className="flex gap-1.5" aria-hidden="true">
      {[1, 2].map((item) => (
        <span key={item} className={`h-1.5 flex-1 rounded-full ${item <= step ? "bg-terracotta" : "bg-line"}`} />
      ))}
    </div>
  );
  const errorLine = error ? (
    <p role="alert" className="text-sm font-medium text-danger">
      {error}
    </p>
  ) : null;
  const quiet = "min-h-11 cursor-pointer font-semibold text-plum-soft underline underline-offset-4";
  const primary = "min-h-13 cursor-pointer rounded-full bg-terracotta font-bold text-white hover:bg-terracotta-deep disabled:opacity-60";

  return (
    <div
      className="fixed inset-0 z-[60] flex items-end justify-center bg-plum/35 p-3 sm:items-center"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="trag-naslov"
        className="flex max-h-[calc(100dvh-1.5rem)] w-full max-w-md flex-col gap-3.5 overflow-auto rounded-[28px] bg-vanilla p-5 sm:p-6"
      >
        {step < 3 ? steps : null}
        {step === 1 ? (
          <>
            <span className="text-[13px] font-bold uppercase tracking-[0.08em] text-terracotta-deep">{fill(t.claim.stepOf, { step: 1 })}</span>
            <h3 id="trag-naslov" className="font-display text-2xl font-extrabold">
              {t.claim.nameTitle}
            </h3>
            <label htmlFor="trag-ime" className="flex flex-col gap-1.5 font-bold">
              {t.claim.nameLabel}
              <input
                ref={nameInput}
                id="trag-ime"
                value={name}
                maxLength={30}
                autoComplete="off"
                placeholder={t.claim.namePlaceholder}
                onChange={(event) => setName(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") next();
                }}
                className="min-h-13 rounded-2xl border-2 border-line bg-white px-4 font-medium text-plum"
              />
            </label>
            <fieldset className="flex flex-col gap-2">
              <legend className="mb-1 font-bold">{t.claim.speciesLabel}</legend>
              <div className="flex flex-wrap gap-2">
                {MEADOW_SPECIES.map((key) => (
                  <button
                    key={key}
                    type="button"
                    aria-pressed={species === key}
                    onClick={() => setSpecies(key)}
                    className={`flex min-h-11 cursor-pointer items-center gap-2 rounded-full border-2 px-3.5 font-semibold ${species === key ? "border-teal bg-mint" : "border-line bg-white"}`}
                  >
                    <span className="size-3.5 rounded-full" style={{ background: SPECIES_COLORS[key] }} aria-hidden="true" />
                    {t.species[key]}
                  </button>
                ))}
              </div>
            </fieldset>
            <fieldset className="flex flex-col gap-2">
              <legend className="mb-1 font-bold">{t.claim.petalLabel}</legend>
              <p className="-mt-1 text-[14px] text-plum-soft">{t.claim.petalHint}</p>
              <div className="flex flex-wrap gap-2">
                {MEADOW_PETALS.map((key) => (
                  <button
                    key={key}
                    type="button"
                    aria-pressed={petal === key}
                    aria-label={t.petals[key]}
                    onClick={() => setPetal(key)}
                    className={`flex size-11 cursor-pointer items-center justify-center rounded-full border-2 ${petal === key ? "border-teal bg-mint" : "border-line bg-white"}`}
                  >
                    <span className="size-6 rounded-full border border-plum/20" style={{ background: PETAL_COLORS[key] }} aria-hidden="true" />
                  </button>
                ))}
              </div>
            </fieldset>
            {errorLine}
            <button type="button" onClick={next} className={primary}>
              {t.claim.next}
            </button>
            <button type="button" onClick={onClose} className={quiet}>
              {t.claim.cancel}
            </button>
          </>
        ) : null}
        {step === 2 ? (
          <>
            <span className="text-[13px] font-bold uppercase tracking-[0.08em] text-terracotta-deep">{fill(t.claim.stepOf, { step: 2 })}</span>
            <h3 id="trag-naslov" className="font-display text-2xl font-extrabold">
              {t.claim.emailTitle}
            </h3>
            <p className="flex items-center gap-2 rounded-2xl bg-white px-4 py-2.5 font-semibold [overflow-wrap:anywhere]">
              <span className="size-3.5 shrink-0 rounded-full border border-plum/20" style={{ background: PETAL_COLORS[petal] }} aria-hidden="true" />
              {fill(t.claim.summary, { name: name.trim(), species: t.species[species], petal: t.petals[petal] })}
            </p>
            <p className="text-[15px] leading-relaxed">{t.claim.emailBody}</p>
            <label htmlFor="trag-email" className="flex flex-col gap-1.5 text-[15px] font-bold">
              {t.claim.emailLabel}
              <input
                ref={emailInput}
                id="trag-email"
                type="email"
                inputMode="email"
                autoComplete="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") send();
                }}
                placeholder={t.claim.emailPlaceholder}
                className="min-h-12 rounded-2xl border-2 border-line bg-white px-4 font-medium text-plum"
              />
            </label>
            <label htmlFor="trag-posveta" className="flex flex-col gap-1.5 text-[15px] font-bold">
              {t.claim.dedicationLabel}
              <textarea
                id="trag-posveta"
                value={dedication}
                maxLength={80}
                rows={2}
                onChange={(event) => setDedication(event.target.value)}
                placeholder={t.claim.dedicationPlaceholder}
                className="min-h-12 resize-none rounded-2xl border-2 border-line bg-white px-4 py-2.5 font-medium text-plum"
              />
              <span className="text-[13px] font-normal text-plum-soft">
                {t.claim.dedicationHint} {[...dedication.trim()].length}/80
              </span>
            </label>
            <label className="flex items-start gap-2.5 text-[14px] leading-snug text-plum-soft">
              <input type="checkbox" checked={consent} onChange={(event) => setConsent(event.target.checked)} className="mt-0.5 size-5 shrink-0 accent-terracotta" />
              {t.claim.consent}
            </label>
            <label className="flex items-start gap-2.5 text-[14px] leading-snug text-plum-soft">
              <input type="checkbox" checked={newsletter} onChange={(event) => setNewsletter(event.target.checked)} className="mt-0.5 size-5 shrink-0 accent-terracotta" />
              {t.claim.newsletter}
            </label>
            <label className="flex items-start gap-2.5 text-[14px] leading-snug text-plum-soft">
              <input type="checkbox" checked={anniversary} onChange={(event) => setAnniversary(event.target.checked)} className="mt-0.5 size-5 shrink-0 accent-terracotta" />
              {t.claim.anniversary}
            </label>
            {errorLine}
            <button type="button" disabled={busy} onClick={send} className={primary}>
              {busy ? t.claim.sending : t.claim.submit}
            </button>
            <button
              type="button"
              onClick={() => {
                setError(null);
                setStep(1);
              }}
              className={quiet}
            >
              {t.claim.back}
            </button>
          </>
        ) : null}
        {step === 3 ? (
          <>
            <span className="text-[13px] font-bold uppercase tracking-[0.08em] text-teal-deep">{t.claim.sentEyebrow}</span>
            <h3 id="trag-naslov" className="font-display text-2xl font-extrabold">
              {t.claim.sentTitle}
            </h3>
            <p className="text-[16px] leading-relaxed [overflow-wrap:anywhere]">
              {fill(viewUrl ? t.claim.sentBodyNoEmail : t.claim.sentBody, { name, number: placed ?? "", email: email.trim() })}
            </p>
            {viewUrl ? (
              <a href={viewUrl} className="font-bold text-teal-deep underline underline-offset-4 [overflow-wrap:anywhere]">
                {viewUrl}
              </a>
            ) : null}
            {newsletter || anniversary ? <p className="text-[14px] text-plum-soft">{viewUrl ? t.claim.sentNoOptIn : t.claim.sentSpam}</p> : null}
            {dayKey && placed ? (
              <div className="flex flex-col gap-2 rounded-2xl bg-white p-4">
                <p className="font-bold">{t.claim.rememberDay.title}</p>
                {rememberState === "saved" ? (
                  <p role="status" className="text-[15px] font-semibold text-teal-deep">
                    {fill(t.claim.rememberDay.saved, { day: rememberDay, month: t.claim.rememberDay.months[rememberMonth - 1] })}
                  </p>
                ) : (
                  <>
                    <p className="text-[14px] leading-snug text-plum-soft">{t.claim.rememberDay.hint}</p>
                    <div className="flex flex-wrap items-end gap-2">
                      <label htmlFor="trag-dan" className="flex flex-col gap-1 text-[14px] font-bold">
                        {t.claim.rememberDay.day}
                        <select
                          id="trag-dan"
                          value={rememberDay}
                          onChange={(event) => setRememberDay(Number(event.target.value))}
                          className="min-h-12 rounded-2xl border-2 border-line bg-white px-3 text-[16px] font-medium text-plum"
                        >
                          <option value={0}>{t.claim.rememberDay.choose}</option>
                          {Array.from({ length: daysInRememberMonth(rememberMonth || 1) }, (_, index) => (
                            <option key={index + 1} value={index + 1}>
                              {index + 1}.
                            </option>
                          ))}
                        </select>
                      </label>
                      <label htmlFor="trag-mjesec" className="flex flex-col gap-1 text-[14px] font-bold">
                        {t.claim.rememberDay.month}
                        <select
                          id="trag-mjesec"
                          value={rememberMonth}
                          onChange={(event) => setRememberMonth(Number(event.target.value))}
                          className="min-h-12 rounded-2xl border-2 border-line bg-white px-3 text-[16px] font-medium text-plum"
                        >
                          <option value={0}>{t.claim.rememberDay.choose}</option>
                          {t.claim.rememberDay.months.map((label, index) => (
                            <option key={label} value={index + 1}>
                              {label}
                            </option>
                          ))}
                        </select>
                      </label>
                      <button
                        type="button"
                        disabled={rememberState === "saving" || rememberDay === 0 || rememberMonth === 0}
                        onClick={saveDay}
                        className="min-h-12 cursor-pointer rounded-full border-2 border-teal bg-mint px-5 font-bold text-teal-deep disabled:opacity-60"
                      >
                        {rememberState === "saving" ? t.claim.rememberDay.saving : t.claim.rememberDay.save}
                      </button>
                    </div>
                    {rememberError ? (
                      <p role="alert" className="text-sm font-medium text-danger">
                        {rememberError}
                      </p>
                    ) : null}
                  </>
                )}
              </div>
            ) : null}
            <div className="flex flex-col gap-2 rounded-2xl bg-butter p-4">
              <p className="font-display text-lg font-extrabold">{t.claim.memorialTitle}</p>
              <p className="text-[15px] leading-relaxed [overflow-wrap:anywhere]">{fill(t.claim.memorialBody, { name })}</p>
              {/* Ime i vrsta putuju iza znaka #, nikad u upitu adrese: /izradi je praćena stranica. */}
              <a href={memorialStartHref(name, species)} className={`${primary} mt-1 flex items-center justify-center px-5 no-underline`}>
                {t.claim.memorialAction}
              </a>
            </div>
            {/* Puno učitavanje, da livada iznova dohvati cvjetove i pokaže novi. */}
            <a
              href={`/livada?trag=${placed ?? ""}`}
              className="flex min-h-12 items-center justify-center rounded-full border-2 border-teal bg-white px-5 font-bold text-teal-deep no-underline"
            >
              {t.claim.sentClose}
            </a>
            {placed ? (
              <ShareSheet
                path={`/livada/trag/${placed}`}
                title={name}
                text={fill(share.texts.trail, { name })}
                label={share.trailPrompt}
                variant="secondary"
              />
            ) : null}
          </>
        ) : null}
      </div>
    </div>
  );
}
