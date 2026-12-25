import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import type { DatePrecision } from "@/lib/format";
import {
  MEADOW_PETALS,
  MEADOW_SPECIES,
  anniversaryDue,
  freshness,
  isRememberDay,
  zagrebDay,
  type MeadowPetal,
  type MeadowRow,
  type MeadowSpecies,
} from "@/lib/meadow";
import { fill } from "@/lib/text";
import { meadow as t } from "@/messages/hr/meadow";
import { renderEmail, sendEmail } from "@/server/email/send";
import { env } from "@/server/env";
import { createAdminClient } from "@/server/supabase/admin";
import { createAnonClient } from "@/server/supabase/anon";
import { subscribeConfirmed } from "@/server/newsletter";
import { LIVADA_PAGE_SIZE, type MemorialCard } from "@/server/memorials/livada";

export const MEADOW_TAG = "livada-tragovi";
const PAGE = 1000;
const MAX_ROWS = 200_000;

/**
 * Svi vidljivi cvjetovi u sažetom obliku. Čita se anonimnim klijentom, pa RLS i ovlasti stupaca
 * jamče da izlaze samo javni podaci (ime, vrsta, boja, broj, datum, adresa spomena).
 * Oznaka „danas” ili „jučer” računa se ovdje, po zagrebačkom kalendaru; popis se osvježava svake minute,
 * pa oznaka nakon ponoći kasni najviše toliko. Nosi i oznaku `livada`: svaka promjena objave ili
 * vidljivosti spomena odmah osvježi i vezu cvijeta na spomen.
 */
export async function listMeadowRows(): Promise<MeadowRow[]> {
  "use cache";
  cacheLife("minutes");
  cacheTag(MEADOW_TAG, "livada");
  const supabase = createAnonClient();
  const today = zagrebDay(new Date());
  const rows: MeadowRow[] = [];
  for (let from = 0; from < MAX_ROWS; from += PAGE) {
    const { data, error } = await supabase
      .from("meadow_flowers")
      .select("number, zone_index, name, species, petal, memorial_slug, created_at")
      .eq("status", "visible")
      .order("number")
      .range(from, from + PAGE - 1);
    if (error) {
      throw new Error(`Livada: čitanje cvjetova: ${error.message}`);
    }
    for (const row of data) {
      if (row.number === null || row.zone_index === null) continue;
      const day = zagrebDay(new Date(row.created_at));
      rows.push([
        row.number,
        row.name,
        Math.max(0, MEADOW_SPECIES.indexOf(row.species as MeadowSpecies)),
        Math.max(0, MEADOW_PETALS.indexOf(row.petal as MeadowPetal)),
        row.memorial_slug ?? "",
        day,
        row.zone_index,
        freshness(day, today),
      ]);
    }
    if (data.length < PAGE) {
      break;
    }
  }
  return rows;
}

/** Koliko dana vrijedi poveznica za potvrdu; nepotvrđeni tragovi se nakon toga brišu. */
export const PENDING_DAYS = 7;

/**
 * Novi trag bez računa (od 14. 12. 2026. vidljiv odmah): upis, broj i mjesto odmah, pa e-mail s poveznicom.
 * Newsletter i godišnji podsjetnik vrijede tek kad posjetitelj potvrdi adresu gumbom iz tog e-maila.
 * Je li poruka otišla, piše u `emailed`; kad nije, `viewUrl` je ista poveznica koju bi donio e-mail bez potvrde.
 * Vraća "limit" ako je s iste adrese u zadnja 24 sata već ostavljeno previše tragova.
 */
export async function createFlower(input: {
  name: string;
  species: MeadowSpecies;
  petal: MeadowPetal;
  email: string;
  newsletter: boolean;
  anniversary: boolean;
  dedication: string | null;
  ipHash: string;
}): Promise<{ number: number; dayKey: string | null; emailed: boolean; viewUrl: string | null } | "limit"> {
  const admin = createAdminClient();
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const { count, error: countError } = await admin
    .from("meadow_flowers")
    .select("id", { count: "exact", head: true })
    .ilike("email", input.email.replace(/[%_\\]/g, "\\$&"))
    .gte("created_at", since);
  if (countError) {
    throw new Error(`Livada: provjera adrese: ${countError.message}`);
  }
  if ((count ?? 0) >= 3) {
    return "limit";
  }
  const consent = [t.claim.consent, input.newsletter ? t.claim.newsletter : null, input.anniversary ? t.claim.anniversary : null]
    .filter(Boolean)
    .join(" ");
  const { data, error } = await admin
    .from("meadow_flowers")
    .insert({
      name: input.name,
      species: input.species,
      petal: input.petal,
      status: "pending",
      number: null,
      email: input.email,
      consent_text: consent,
      email_saved_at: new Date().toISOString(),
      newsletter_opt_in: input.newsletter,
      anniversary_opt_in: input.anniversary,
      dedication: input.dedication,
      dedication_status: input.dedication ? "pending" : "none",
      ip_hash: input.ipHash,
    })
    .select("claim_token, view_key, day_key")
    .single();
  if (error) {
    throw new Error(`Livada: upis traga: ${error.message}`);
  }
  const { data: placed, error: placeError } = await admin.rpc("confirm_meadow_flower", { p_token: data.claim_token });
  const row = placed?.[0];
  if (placeError || !row) {
    throw new Error(`Livada: mjesto na livadi: ${placeError?.message ?? "nema retka"}`);
  }
  const optIn = input.newsletter || input.anniversary;
  const { html, text } = renderEmail({
    heading: t.email.heading,
    paragraphs: [fill(t.email.paragraph, { name: input.name, number: row.number }), ...(optIn ? [t.email.optIn] : [])],
    button: optIn
      ? { label: t.email.buttonConfirm, url: `${env.siteUrl}/livada/potvrda?t=${data.claim_token}` }
      : { label: t.email.buttonView, url: mineUrl(data.view_key) },
    footnote: t.email.footnote,
  });
  // sendEmail ne baca grešku nego vraća je li servis prihvatio poruku. U odgovor nikad ne ide claim_token:
  // njime bi se adresa potvrdila bez pristupa sandučiću.
  const emailed = await sendEmail({ to: input.email, subject: t.email.subject, html, text });
  // Ključ za upis „dana kojeg se sjećaš” ide samo onome tko je uključio godišnji podsjetnik.
  return { number: row.number, dayKey: input.anniversary ? data.day_key : null, emailed, viewUrl: emailed ? null : mineUrl(data.view_key) };
}

const DAY_KEY = /^[0-9a-f]{32}$/;

/**
 * „Dan kojeg se sjećaš”: dan i mjesec na koji stiže godišnji podsjetnik, umjesto datuma upisa.
 * Upisuje se ključem iz odgovora na slanje traga, samo prvi dan i samo uz uključen podsjetnik.
 */
export async function saveRememberDay(input: { number: number; key: string; month: number; day: number }): Promise<boolean> {
  if (!DAY_KEY.test(input.key) || !Number.isInteger(input.number) || input.number < 1 || !isRememberDay(input.month, input.day)) {
    return false;
  }
  const { data, error } = await createAdminClient().rpc("set_meadow_remember_day", {
    p_number: input.number,
    p_key: input.key,
    p_month: input.month,
    p_day: input.day,
    p_consent: t.claim.rememberDay.consent,
  });
  if (error) {
    throw new Error(`Livada: dan sjećanja: ${error.message}`);
  }
  return data === true;
}

export type FlowerCard = {
  slug: string;
  coverPhotoId: string | null;
  birthDate: string | null;
  birthPrecision: DatePrecision;
  deathDate: string | null;
  deathPrecision: DatePrecision;
  candleCount: number;
};

/**
 * Podaci spomena za karticu cvijeta: naslovna fotografija, godine i broj svijeća. Baza ih vraća samo
 * za vidljiv cvijet čiji je spomen objavljen i javan; čita se tek kad posjetitelj otvori karticu.
 */
export async function getFlowerCard(number: number): Promise<FlowerCard | null> {
  "use cache";
  cacheLife("minutes");
  cacheTag(MEADOW_TAG, "livada");
  if (!Number.isInteger(number) || number < 1 || number > 1e12) {
    return null;
  }
  const { data, error } = await createAnonClient().rpc("meadow_flower_card", { p_number: number });
  if (error) {
    throw new Error(`Livada: kartica cvijeta: ${error.message}`);
  }
  const row = data?.[0];
  if (!row) {
    return null;
  }
  return {
    slug: row.slug,
    coverPhotoId: row.cover_photo_id,
    birthDate: row.birth_date,
    birthPrecision: row.birth_precision as DatePrecision,
    deathDate: row.death_date,
    deathPrecision: row.death_precision as DatePrecision,
    candleCount: row.candle_count,
  };
}

/**
 * Javni objavljeni spomeni jedne skupine pasmina (ista pasmina pisana na više načina), najnoviji prvi.
 * `variants` su zapisi iz javnog popisa pasmina; baza i ovdje vraća samo objavljene javne spomene.
 */
export async function listLivadaByBreeds(
  species: string | null,
  variants: string[],
  page: number,
): Promise<{ items: MemorialCard[]; hasMore: boolean }> {
  "use cache";
  cacheLife("minutes");
  cacheTag("livada");
  const { data, error } = await createAnonClient().rpc("livada_by_breeds", {
    p_breeds: variants,
    ...(species ? { p_species: species } : {}),
    p_offset: page * LIVADA_PAGE_SIZE,
    p_limit: LIVADA_PAGE_SIZE + 1,
  });
  if (error) {
    throw new Error(`Livada: spomeni po pasmini: ${error.message}`);
  }
  const rows = data ?? [];
  return {
    items: rows.slice(0, LIVADA_PAGE_SIZE).map((row) => ({
      id: row.id,
      slug: row.slug,
      name: row.name,
      species: row.species,
      breed: row.breed,
      coverPhotoId: row.cover_photo_id,
      birthDate: row.birth_date,
      birthPrecision: row.birth_precision as DatePrecision,
      deathDate: row.death_date,
      deathPrecision: row.death_precision as DatePrecision,
      candleCount: row.candle_count,
    })),
    hasMore: rows.length > LIVADA_PAGE_SIZE,
  };
}

export function trailUrl(number: number): string {
  return `${env.siteUrl}/livada/trag/${number}`;
}

/**
 * Poveznica „Pogledaj svoj cvijet” iz e-maila. Ključ je iza znaka #, pa ne stiže ni poslužitelju ni analitici;
 * stranica ga zamijeni za broj cvijeta i zapamti cvijet u tom pregledniku kao „Moj cvijet”.
 */
export function mineUrl(viewKey: string): string {
  return `${env.siteUrl}/livada/moj#k=${viewKey}`;
}

const VIEW_KEY = /^[0-9a-f]{32}$/;

/**
 * Broj vidljivog cvijeta za ključ prepoznavanja iz e-maila, ili null. Ključ služi samo tome:
 * ne potvrđuje adresu i ne odjavljuje podsjetnik (to radi claim_token, koji preglednik nikad ne dobiva).
 */
export async function findFlowerByViewKey(key: string): Promise<number | null> {
  if (!VIEW_KEY.test(key)) {
    return null;
  }
  const { data, error } = await createAdminClient().rpc("meadow_flower_by_view_key", { p_key: key });
  if (error) {
    throw new Error(`Livada: prepoznavanje cvijeta: ${error.message}`);
  }
  return typeof data === "number" && data > 0 ? data : null;
}

export type CandleSummary = { total: number; pets: number };

/** Zbroj svijeća i broj ljubimaca u zadanom razdoblju, samo na javnim objavljenim spomenima. */
export async function getCandleSummary(sinceIso: string, untilIso: string): Promise<CandleSummary> {
  "use cache";
  cacheLife("minutes");
  cacheTag("livada");
  const { data, error } = await createAnonClient().rpc("evening_candle_summary", { p_since: sinceIso, p_until: untilIso });
  if (error) {
    throw new Error(`Livada: sažetak svijeća: ${error.message}`);
  }
  const row = data?.[0];
  return { total: Number(row?.candles ?? 0), pets: Number(row?.pets ?? 0) };
}

export type PublicTrail = {
  number: number;
  zoneIndex: number;
  name: string;
  species: MeadowSpecies;
  petal: MeadowPetal;
  memorialSlug: string | null;
  day: string;
  dedication: string | null;
};

/** Javni podaci jednog traga za njegovu stranicu; posveta samo ako je odobrena. */
export async function getPublicTrail(number: number): Promise<PublicTrail | null> {
  "use cache";
  cacheLife("minutes");
  // I oznaka `livada`: skrivanje spomena odveže cvijet, pa stranica cvijeta ne smije dalje nuditi spomen.
  cacheTag(MEADOW_TAG, "livada", `livada-trag:${number}`);
  if (!Number.isInteger(number) || number < 1 || number > 1e12) {
    return null;
  }
  const { data, error } = await createAnonClient().rpc("public_meadow_trail", { p_number: number });
  if (error) {
    throw new Error(`Livada: čitanje traga: ${error.message}`);
  }
  const row = data?.[0];
  if (!row) {
    return null;
  }
  return {
    number: row.number,
    zoneIndex: row.zone_index,
    name: row.name,
    species: (MEADOW_SPECIES as readonly string[]).includes(row.species) ? (row.species as MeadowSpecies) : "drugo",
    petal: (MEADOW_PETALS as readonly string[]).includes(row.petal) ? (row.petal as MeadowPetal) : "terakota",
    memorialSlug: row.memorial_slug,
    day: zagrebDay(new Date(row.confirmed_at ?? row.created_at)),
    dedication: row.dedication,
  };
}

/**
 * Svi tragovi s uključenim godišnjim podsjetnikom, stranicu po stranicu po `id`. API u jednom odgovoru vraća
 * ograničen broj redaka (zadano 1000) i to ne javlja, pa se čita dok ne stigne prazna stranica.
 */
async function* anniversaryFlowers(admin: ReturnType<typeof createAdminClient>) {
  for (let after: string | null = null; ; ) {
    let query = admin
      .from("meadow_flowers")
      .select("id, number, name, email, claim_token, confirmed_at, anniversary_last_year, remember_month, remember_day")
      .eq("status", "visible")
      .eq("anniversary_opt_in", true)
      .not("email", "is", null)
      .not("confirmed_at", "is", null)
      .not("email_confirmed_at", "is", null)
      .order("id")
      .limit(PAGE);
    if (after !== null) query = query.gt("id", after);
    const { data, error } = await query;
    if (error) {
      throw new Error(`Livada: čitanje podsjetnika: ${error.message}`);
    }
    if (data.length === 0) return;
    yield* data;
    after = data[data.length - 1].id;
  }
}

/**
 * Godišnji podsjetnik: jednom godišnje poveznica na cvijet. Stiže na „dan kojeg se sjećaš” ako ga je
 * posjetitelj upisao, inače na dan kad je trag potvrđen. Samo uz privolu i potvrđenu adresu;
 * 29. veljače se u običnoj godini šalje 28. veljače. Ponovni ili istodobni poziv istog dana ne šalje dvaput.
 * U poruci nema ni riječi o spomenu ni o Memorijalu. Baca grešku kad neka poruka nije otišla, da se poziv ponovi.
 */
export async function sendDueAnniversaries(now: Date = new Date()): Promise<number> {
  const admin = createAdminClient();
  const year = Number(zagrebDay(now).slice(0, 4));
  let sent = 0;
  let failed = 0;
  for await (const row of anniversaryFlowers(admin)) {
    if (!row.email || !row.confirmed_at || row.number === null) continue;
    const due = anniversaryDue(
      { placedAt: row.confirmed_at, rememberMonth: row.remember_month, rememberDay: row.remember_day, lastYear: row.anniversary_last_year },
      now,
    );
    if (!due) continue;
    // Prvo zapis, zatim slanje: bez retka je poruku u međuvremenu preuzeo drugi poziv, trag je skriven ili je
    // podsjetnik odjavljen.
    const { data: claimed, error: claimError } = await admin
      .from("meadow_flowers")
      .update({ anniversary_last_year: year })
      .eq("id", row.id)
      .eq("status", "visible")
      .eq("anniversary_opt_in", true)
      .or(`anniversary_last_year.is.null,anniversary_last_year.lt.${year}`)
      .select("id");
    if (claimError) {
      failed += 1;
      continue;
    }
    if (claimed.length === 0) continue;
    const opening =
      due.kind === "day"
        ? t.anniversaryEmail.rememberedDay
        : fill(due.years === 1 ? t.anniversaryEmail.oneYear : t.anniversaryEmail.years, { years: due.years });
    const { html, text } = renderEmail({
      heading: fill(t.anniversaryEmail.heading, { name: row.name }),
      paragraphs: [opening, t.anniversaryEmail.paragraph],
      button: { label: t.anniversaryEmail.button, url: trailUrl(row.number) },
      footnote: fill(t.anniversaryEmail.footnote, { url: `${env.siteUrl}/livada/podsjetnik-odjava?t=${row.claim_token}` }),
    });
    const delivered = await sendEmail({ to: row.email, subject: fill(t.anniversaryEmail.subject, { name: row.name }), html, text });
    if (delivered) {
      sent += 1;
      continue;
    }
    // Zapis se povlači, inače bi poruka ove godine vrijedila kao poslana.
    failed += 1;
    await admin.from("meadow_flowers").update({ anniversary_last_year: row.anniversary_last_year }).eq("id", row.id);
  }
  if (failed > 0) {
    throw new Error(`Livada: godišnji podsjetnici koji nisu poslani: ${failed}`);
  }
  return sent;
}

/** Odjava godišnjeg podsjetnika gumbom s poveznice iz e-maila. */
export async function stopAnniversary(token: string): Promise<boolean> {
  if (!TOKEN.test(token)) {
    return false;
  }
  const { data, error } = await createAdminClient()
    .from("meadow_flowers")
    .update({ anniversary_opt_in: false })
    .eq("claim_token", token)
    .select("id");
  return !error && (data?.length ?? 0) > 0;
}

const TOKEN = /^[0-9a-f]{48}$/;

/**
 * Gumb iz e-maila: potvrđuje adresu (i, za stare tragove koji još čekaju, daje im mjesto na livadi).
 * Tek potvrđena adresa uključuje newsletter, ako je tražen uz trag.
 */
export async function confirmFlower(
  token: string,
): Promise<{ number: number; zoneIndex: number; species: MeadowSpecies; name: string; newlyConfirmed: boolean } | null> {
  if (!TOKEN.test(token)) {
    return null;
  }
  const admin = createAdminClient();
  const { data, error } = await admin.rpc("confirm_meadow_flower", { p_token: token });
  if (error) {
    throw new Error(`Livada: potvrda traga: ${error.message}`);
  }
  const row = data?.[0];
  if (!row) {
    return null;
  }
  const { data: emailData, error: emailError } = await admin.rpc("confirm_meadow_email", { p_token: token });
  if (emailError) {
    throw new Error(`Livada: potvrda adrese: ${emailError.message}`);
  }
  const confirmed = emailData?.[0];
  if (confirmed?.newly_confirmed && confirmed.newsletter_opt_in && confirmed.email) {
    await subscribeConfirmed(confirmed.email, "livada", t.claim.newsletter).catch((failure) => {
      console.error("[livada] newsletter uz potvrdu adrese nije upisan", failure);
    });
  }
  return {
    number: row.number,
    zoneIndex: row.zone_index,
    species: (MEADOW_SPECIES as readonly string[]).includes(row.species) ? (row.species as MeadowSpecies) : "drugo",
    name: row.name,
    newlyConfirmed: row.newly_confirmed,
  };
}

/** Briše tragove koji nisu potvrđeni u roku; njihov e-mail se ne čuva. */
export async function purgePendingFlowers(): Promise<number> {
  const before = new Date(Date.now() - PENDING_DAYS * 24 * 60 * 60 * 1000).toISOString();
  const { data, error } = await createAdminClient()
    .from("meadow_flowers")
    .delete()
    .eq("status", "pending")
    .lt("created_at", before)
    .select("id");
  if (error) {
    throw new Error(`Livada: brisanje nepotvrđenih: ${error.message}`);
  }
  return data?.length ?? 0;
}
