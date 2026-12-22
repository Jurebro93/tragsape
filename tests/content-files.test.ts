import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import cremation from "../content/imenik/krematoriji.json";
import corrections from "../content/imenik/ispravci.json";
import registry from "../content/imenik/veterinari.json";
import { hubGroupOf } from "@/lib/content/hubs";
import { isCluster } from "@/lib/content/types";
import { directoryEmail, phoneNumbers, type CremationEntry, type VetEntry } from "@/lib/directory";
import { publicTools, toolPath } from "@/lib/tools/registry";
import { listVets } from "@/server/directory";
import { mergedArticles, readArticleFiles } from "./helpers/article-files";

/**
 * Stvarni podaci iz content/clanci i content/imenik: kontakti na koje se može zvati i pisati, poveznice
 * koje vode na nešto što postoji i hitni članci u području u kojem ih čitatelj traži.
 */

const root = new URL("../", import.meta.url);
const articles = readArticleFiles();
const slugs = new Set(articles.map((article) => article.slug));
const merged = mergedArticles();

/** Tekst bez odredišta poveznica, da se brojevi i znak @ iz adresa ne čitaju kao kontakti. */
const visibleText = (body: string) => body.replace(/\]\([^)]*\)/g, "]");
/** Pozivni broj može biti i u zagradi, npr. „(01) 4833 888”. */
const PHONE = /(?<![\d.,/–-])(?:\+385|\(0\d{1,2}\)|0\d{1,2})[ /][\d /-]{5,}\d/g;
const EMAIL = /[^\s@|()<>,;:]+@[^\s@|()<>,;:]*/g;

function badEmail(value: string): boolean {
  const email = directoryEmail(value);
  // Dio ispred @ ne smije početi ni završiti točkom; dvije točke zaredom također nisu adresa.
  return email === null || /^\.|\.@|\.\./.test(email);
}

describe("poveznice iz članaka", () => {
  const toolPaths = new Set(publicTools().map((tool) => toolPath(tool.slug)));

  function problem(path: string): string | null {
    const [, section, rest, topic] = path.split("/");
    if (section === "clanci-slike") return existsSync(new URL(`public${path}`, root)) ? null : "slika ne postoji";
    if (section === "vodic" && rest === "tema") return isCluster(topic) ? null : "tema ne postoji";
    if (section === "vodic" && rest) {
      if (rest in merged) return `članak je spojen u ${merged[rest]}`;
      return slugs.has(rest) || existsSync(new URL(`src/app/vodic/${rest}/page.tsx`, root)) ? null : "članak ne postoji";
    }
    if (section === "alati" && rest) return toolPaths.has(path) ? null : "alat ne postoji ili nije javan";
    return existsSync(new URL(`src/app${path}/page.tsx`, root)) ? null : "stranica ne postoji";
  }

  it("unutarnje poveznice vode na postojeće, nespojene članke, javne alate i stranice", () => {
    let checked = 0;
    for (const article of articles) {
      for (const [, path] of article.body.matchAll(/\]\((\/[^)\s#?]*)[^)]*\)/g)) {
        checked += 1;
        expect(problem(path), `${article.slug}: ${path}`).toBeNull();
      }
    }
    expect(checked).toBeGreaterThan(500);
  });

  it("poveznice na članke zapisane u kodu vode na postojeće članke", () => {
    const source = new URL("src/", root);
    const files = readdirSync(source, { recursive: true, encoding: "utf8" }).filter((name) => /\.tsx?$/.test(name));
    const found = files.flatMap((name) =>
      [...readFileSync(new URL(name, source), "utf8").matchAll(/["'`](\/vodic\/[a-z0-9-]+)["'`]/g)].map((match) => ({ name, path: match[1] })),
    );
    expect(found.length).toBeGreaterThan(0);
    for (const { name, path } of found) {
      expect(problem(path), `${name}: ${path}`).toBeNull();
    }
  });

  it("skripta za unos članaka ne nalazi pogrešaka", () => {
    const script = fileURLToPath(new URL("scripts/seed-articles.mjs", root));
    expect(execFileSync(process.execPath, [script, "--check"], { encoding: "utf8" })).toContain("bez pogrešaka");
  });
});

describe("popis tema", () => {
  it("ne nudi teme čiji su članci već napisani ili spojeni u drugi članak", () => {
    const script = fileURLToPath(new URL("scripts/teme.mjs", root));
    const next = execFileSync(process.execPath, [script, "--next", "1000"], { encoding: "utf8" })
      .trim()
      .split("\n")
      .map((line) => line.split("|")[0]);
    expect(next.length).toBeGreaterThan(0);
    expect(next.filter((slug) => slug in merged || slugs.has(slug))).toEqual([]);
  });
});

describe("kontakti u člancima", () => {
  it("telefon je broj koji se može nazvati, a e-mail prava adresa", () => {
    let phones = 0;
    let emails = 0;
    for (const article of articles) {
      const text = visibleText(article.body);
      for (const [phone] of text.matchAll(PHONE)) {
        phones += 1;
        expect(phoneNumbers(phone).map((item) => item.tel), `${article.slug}: ${phone}`).toEqual([expect.stringMatching(/^\+385[1-9]\d+$/)]);
      }
      for (const [email] of text.matchAll(EMAIL)) {
        emails += 1;
        // Točka na kraju rečenice nije dio adrese.
        expect(badEmail(email.replace(/\.$/, "")), `${article.slug}: ${email}`).toBe(false);
      }
    }
    expect(phones).toBeGreaterThan(10);
    expect(emails).toBeGreaterThan(5);
  });
});

describe("hitni članci", () => {
  const URGENT = /hitn|prva pomo|ugriz|ubod|progut|pojeo|udar|torzij|napadaj|trovanj|otrov|kuga|parvo|stenecak|ne moze mokriti/;

  it("naslov koji govori o hitnom stanju ili otrovanju svrstava članak u „Hitna stanja” ili „Otrovanja”", () => {
    const urgent = articles.filter(
      (article) => article.cluster === "zdravlje" && URGENT.test(`${article.title.toLowerCase()} ${article.slug.replaceAll("-", " ")}`),
    );
    expect(urgent.length).toBeGreaterThan(15);
    for (const article of urgent) {
      expect(["hitno", "otrovi"], article.slug).toContain(hubGroupOf(article.slug));
    }
  });
});

describe("kontakti u imeniku", () => {
  /** Zapisi iz upisnika koji izgledaju pogrešno, a točan podatak se iz istih podataka ne može zaključiti. */
  const DOUBTFUL_EMAILS = [
    // „gmail.net” nije Gmailova domena.
    "anima-vita-opca-veterinarska-praksa-za-male-dubrovnik",
  ];

  /** Krnji brojevi iz upisnika: prikazuju se, ali bez poveznice za poziv. */
  const DOUBTFUL_PHONES = [
    "specijalisticka-veterinarska-ambulanta-za-male-vrbovec",
    "vau-vau-opatija",
    "veterinarska-stanica-sisak-podrucna-veterinarska-sunja",
    "veterinarska-stanica-vrbovec-specijalisticka-dugo-selo",
  ];

  it("telefon koji se prikazuje uz ustanovu ima sve znamenke", () => {
    const wrong = listVets().filter((vet) => phoneNumbers(vet.phone).some(({ tel }) => !/^\+385[1-9]\d{7,8}$/.test(tel ?? "")));
    expect(wrong.map((vet) => vet.id).sort()).toEqual(DOUBTFUL_PHONES);
  });

  it("krematoriji i groblja imaju telefon, e-mail i web stranicu koji rade kao poveznice", () => {
    for (const entry of cremation as CremationEntry[]) {
      const phones = phoneNumbers(entry.phone ?? "");
      expect(phones.length, entry.name).toBeGreaterThan(0);
      for (const phone of phones) expect(phone.tel, `${entry.name}: ${phone.label}`).toMatch(/^\+385[1-9]\d+$/);
      expect(badEmail(entry.email ?? ""), `${entry.name}: ${entry.email}`).toBe(false);
      for (const url of [entry.website, entry.price_url]) {
        if (url !== null) expect(url, entry.name).toMatch(/^https:\/\/[^\s/]+\.[a-z]{2,}(\/\S*)?$/);
      }
    }
  });

  it("e-mail koji se prikazuje uz ustanovu je ispravna adresa kod postojećeg pružatelja", () => {
    const wrong = listVets().filter((vet) => {
      const email = directoryEmail(vet.email);
      return email !== null && (badEmail(email) || /@(gmail|hotmail|outlook)\.(?!com$)/i.test(email));
    });
    expect(wrong.map((vet) => vet.id).sort()).toEqual([...DOUBTFUL_EMAILS].sort());
  });

  it("ustanove imaju poštanski broj, koordinate u Hrvatskoj i ispravnu web adresu", () => {
    for (const vet of listVets()) {
      expect(vet.postalCode, vet.id).toMatch(/^\d{5}$/);
      if (vet.lat !== null && vet.lng !== null) {
        expect(vet.lat > 42.3 && vet.lat < 46.6 && vet.lng > 13.4 && vet.lng < 19.5, `${vet.id}: ${vet.lat}, ${vet.lng}`).toBe(true);
      }
      if (vet.website) expect(vet.website, vet.id).toMatch(/^https?:\/\/[^\s/]+\.[a-z]{2,}(\/\S*)?$/i);
    }
  });

  it("svaki ispravak se odnosi na postojeći zapis i ima razlog", () => {
    const ids = new Set((registry.entries as VetEntry[]).map((entry) => entry.id));
    const all = [
      ...corrections.hidden,
      ...corrections.farmAndIndustry,
      ...Object.entries(corrections.fields).map(([id, fix]) => ({ id, reason: fix.reason })),
    ];
    for (const item of all) {
      expect(ids.has(item.id), item.id).toBe(true);
      expect(item.reason.length, item.id).toBeGreaterThan(10);
    }
  });

  it("Veterinarska stanica Novska ima punu adresu e-pošte, istu kao njezina područna ambulanta", () => {
    const email = (id: string) => directoryEmail(listVets().find((vet) => vet.id === id)?.email ?? "");
    expect(email("veterinarska-stanica-novska")).toBe("vetnovska@gmail.com");
    expect(email("veterinarska-stanica-novska")).toBe(email("veterinarska-stanica-novska-podrucna-novska"));
  });
});
