import { checkDedication, checkFlowerName, type MeadowPetal, type MeadowSpecies } from "@/lib/meadow";

/**
 * Obrazac za cvijet: što je upisano, gdje pripada koja greška i koji je korak zapisan u povijesti preglednika.
 * Čista logika bez pohrane: upisano živi samo u memoriji otvorene stranice, nikad u adresi ni u pregledniku.
 */
export type ClaimDraft = {
  name: string;
  /** Vrsta se ne bira unaprijed: lako bi se mačka poslala kao pas. */
  species: MeadowSpecies | null;
  petal: MeadowPetal;
  email: string;
  dedication: string;
  consent: boolean;
  newsletter: boolean;
  anniversary: boolean;
  /** Kad je obrazac za ovog ljubimca prvi put otvoren; poslužitelj odbija slanje brže od čovjeka. */
  startedAt: number;
};

/**
 * Obrazac pri otvaranju. Nakon slučajnog zatvaranja vraća sve što je bilo upisano. Kad se otvara za drugo ime
 * (iz pretrage ili poveznice), od starog ostaje samo e-mail: posveta i privola pripadaju onom ljubimcu.
 */
export function openClaimDraft(previous: ClaimDraft | null, name: string, now: number): ClaimDraft {
  if (previous && (name === "" || name === previous.name.trim())) {
    return previous;
  }
  return {
    name,
    species: null,
    petal: "terakota",
    email: previous?.email ?? "",
    dedication: "",
    consent: false,
    newsletter: false,
    anniversary: false,
    startedAt: now,
  };
}

/**
 * Što s upisanim kad stigne odgovor da je cvijet poslan. Slanje traje i nakon zatvaranja obrasca, pa posjetitelj u
 * međuvremenu može otvoriti isti ili drugi obrazac: potvrda se pokaže uvijek osim usred upisivanja za drugog ljubimca,
 * a poslano se zaboravlja, da se isti cvijet ne pošalje dvaput.
 */
export function settleSentDraft(current: ClaimDraft | null, formOpen: boolean, sent: ClaimDraft): { confirm: boolean; draft: ClaimDraft | null } {
  const other = current !== null && current.startedAt !== sent.startedAt;
  return { confirm: !(other && formOpen), draft: other ? current : null };
}

export type ClaimField = "name" | "species" | "email" | "consent" | "dedication" | "form";
/** Ključ poruke iz `meadow.claim.errors`. */
export type ClaimErrorKey =
  | "empty"
  | "long"
  | "chars"
  | "blocked"
  | "species"
  | "email"
  | "consent"
  | "rate"
  | "limit"
  | "dedicationLong"
  | "dedicationChars"
  | "dedicationBlocked"
  | "failed";
export type ClaimErrors = Partial<Record<ClaimField, ClaimErrorKey>>;

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** Prvi korak: ime i vrsta. Prazan objekt znači da se može dalje. */
export function checkPetStep(draft: ClaimDraft): ClaimErrors {
  const name = checkFlowerName(draft.name);
  return {
    ...(name.ok ? {} : { name: name.reason }),
    ...(draft.species === null ? { species: "species" as const } : {}),
  };
}

/** Drugi korak: e-mail, obavezna privola i neobavezna posveta. */
export function checkEmailStep(draft: ClaimDraft): ClaimErrors {
  const dedication = checkDedication(draft.dedication);
  return {
    ...(EMAIL.test(draft.email.trim()) ? {} : { email: "email" as const }),
    ...(draft.consent ? {} : { consent: "consent" as const }),
    ...(dedication.ok ? {} : { dedication: dedication.reason }),
  };
}

const SERVER_FIELDS: Record<ClaimErrorKey, ClaimField> = {
  empty: "name",
  long: "name",
  chars: "name",
  blocked: "name",
  species: "species",
  email: "email",
  consent: "consent",
  dedicationLong: "dedication",
  dedicationChars: "dedication",
  dedicationBlocked: "dedication",
  rate: "form",
  limit: "form",
  failed: "form",
};

/** Greška koju je vratio poslužitelj, uz polje kojem pripada; nepoznata stoji uz gumb. */
export function serverClaimErrors(error: unknown): ClaimErrors {
  const key = typeof error === "string" && Object.hasOwn(SERVER_FIELDS, error) ? (error as ClaimErrorKey) : "failed";
  return { [SERVER_FIELDS[key]]: key };
}

/** Oznake livade u stanju zapisa povijesti (`history.state`): cijeli zaslon i korak obrasca. Bez ijednog podatka. */
export type MeadowHistory = { full: boolean; claim: 0 | 1 | 2 };

export function readMeadowHistory(state: unknown): MeadowHistory {
  const value = typeof state === "object" && state !== null ? (state as { livadaFull?: unknown; livadaClaim?: unknown }) : {};
  return {
    full: value.livadaFull === true,
    claim: value.livadaClaim === 1 || value.livadaClaim === 2 ? value.livadaClaim : 0,
  };
}

export function meadowHistoryState({ full, claim }: MeadowHistory): Record<string, unknown> {
  return { ...(full ? { livadaFull: true } : {}), ...(claim > 0 ? { livadaClaim: claim } : {}) };
}
