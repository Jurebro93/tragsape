import { plural } from "@/lib/text";

export type DatePrecision = "day" | "month" | "year";

const fullDate = new Intl.DateTimeFormat("hr-HR", {
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});
const monthYear = new Intl.DateTimeFormat("hr-HR", { month: "long", year: "numeric", timeZone: "UTC" });

function parseIsoDate(value: string): Date {
  const [year, month, day] = value.split("-").map(Number);
  return new Date(Date.UTC(year, (month || 1) - 1, day || 1));
}

/** Datum iz baze (YYYY-MM-DD) prikazan onoliko točno koliko vlasnik zna. */
export function formatPetDate(value: string | null, precision: DatePrecision = "day"): string | null {
  if (!value) {
    return null;
  }
  const date = parseIsoDate(value);
  if (precision === "year") {
    return `${date.getUTCFullYear()}.`;
  }
  if (precision === "month") {
    return monthYear.format(date);
  }
  return fullDate.format(date);
}

/** Raspon života: „14. ožujka 2012. – 2. listopada 2026." */
export function formatLifespan(
  birth: { date: string | null; precision: DatePrecision },
  death: { date: string | null; precision: DatePrecision },
): string | null {
  const from = formatPetDate(birth.date, birth.precision);
  const to = formatPetDate(death.date, death.precision);
  if (from && to) {
    return `${from} – ${to}`;
  }
  return from ?? to;
}

/** Zadnji dan razdoblja koje datum stvarno označava: „2020.” je u bazi 1. 1. 2020., a znači bilo koji dan te godine. */
export function latestDay(value: string, precision: DatePrecision): string {
  if (precision === "day") {
    return value;
  }
  const date = parseIsoDate(value);
  const year = date.getUTCFullYear();
  return new Date(Date.UTC(year, precision === "year" ? 12 : date.getUTCMonth() + 1, 0)).toISOString().slice(0, 10);
}

/** Prvi dan istog razdoblja. */
function earliestDay(value: string, precision: DatePrecision): string {
  return precision === "day" ? value : precision === "month" ? `${value.slice(0, 7)}-01` : `${value.slice(0, 4)}-01-01`;
}

/**
 * Navršene godine između dva datuma, ili null ako se ne mogu pouzdano izračunati: kad je datum poznat
 * samo po godini ili mjesecu, rezultat mora biti isti za najraniji i za najkasniji mogući dan.
 */
export function yearsBetween(
  birth: string | null,
  death: string | null,
  birthPrecision: DatePrecision = "day",
  deathPrecision: DatePrecision = "day",
): number | null {
  if (!birth || !death) {
    return null;
  }
  const fewest = fullYears(latestDay(birth, birthPrecision), earliestDay(death, deathPrecision));
  const most = fullYears(earliestDay(birth, birthPrecision), latestDay(death, deathPrecision));
  return fewest === most ? fewest : null;
}

function fullYears(birth: string, death: string): number | null {
  const from = parseIsoDate(birth);
  const to = parseIsoDate(death);
  let years = to.getUTCFullYear() - from.getUTCFullYear();
  const beforeBirthday =
    to.getUTCMonth() < from.getUTCMonth() ||
    (to.getUTCMonth() === from.getUTCMonth() && to.getUTCDate() < from.getUTCDate());
  if (beforeBirthday) {
    years -= 1;
  }
  return years >= 0 ? years : null;
}

export function formatYears(years: number): string {
  return plural(years, { one: "godina", few: "godine", other: "godina" });
}

/** Datum i vrijeme događaja (poruka, narudžba) u hrvatskoj zoni. */
export function formatDateTime(value: string | Date): string {
  return new Intl.DateTimeFormat("hr-HR", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Europe/Zagreb",
  }).format(typeof value === "string" ? new Date(value) : value);
}

/** Iznos u centima kao „19,00 €". */
export function formatEuro(cents: number): string {
  return new Intl.NumberFormat("hr-HR", { style: "currency", currency: "EUR" }).format(cents / 100);
}
