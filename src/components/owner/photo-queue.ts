/** Čista logika uz fotografije spomena: red za učitavanje, mjesto nove fotografije i pomicanje. */

/** Koliko fotografija smije putovati istodobno: brže od jedne po jedne, a da slaba veza i dalje stigne. */
export const PARALLEL_UPLOADS = 2;

/** Nakon ovih odgovora ni sljedeća fotografija ne bi prošla, pa se ostatak ne šalje uzalud. */
const FINAL_ERRORS = new Set(["limit", "rate", "auth", "forbidden"]);

export type SendResult<Added> = { added: Added } | { error: string };

export type UploadFailure = { index: number; error: string };

/**
 * Šalje stavke redom, najviše dvije istodobno. Neuspjeh jedne ne prekida ostale; one koje se zbog pune
 * granice ili konačnog odgovora nisu ni slale vraćaju se među neuspjelima, s istim razlogom.
 */
export function runUploadQueue<Item, Added>({
  items,
  room,
  firstAlone,
  send,
  onAdded,
  onProgress,
}: {
  items: readonly Item[];
  /** Koliko fotografija još stane u ovom trenutku; već dodane iz ovog reda više se ne broje. */
  room: () => number;
  /** Spomen još nema fotografiju: dok prva ne prođe ide se jedna po jedna, jer ona postaje naslovna. */
  firstAlone: boolean;
  send: (item: Item) => Promise<SendResult<Added>>;
  onAdded: (added: Added, index: number) => void;
  /** Koliko ih je završeno, uspješno ili ne. */
  onProgress: (settled: number) => void;
}): Promise<UploadFailure[]> {
  return new Promise((resolve) => {
    const failures: UploadFailure[] = [];
    let next = 0;
    let active = 0;
    let added = 0;
    let settled = 0;
    let stopped: string | null = null;

    async function start(index: number) {
      active += 1;
      const result = await send(items[index]).catch(() => ({ error: "generic" }));
      active -= 1;
      settled += 1;
      if ("added" in result) {
        added += 1;
        onAdded(result.added, index);
      } else {
        failures.push({ index, error: result.error });
        if (FINAL_ERRORS.has(result.error)) {
          stopped = result.error;
        }
      }
      onProgress(settled);
      advance();
    }

    function advance() {
      const parallel = firstAlone && added === 0 ? 1 : PARALLEL_UPLOADS;
      while (stopped === null && next < items.length && active < parallel && active < room()) {
        void start(next);
        next += 1;
      }
      if (active === 0) {
        for (; next < items.length; next += 1) {
          failures.push({ index: next, error: stopped ?? "limit" });
        }
        resolve(failures.sort((a, b) => a.index - b.index));
      }
    }

    advance();
  });
}

/** Imena neuspjelih datoteka, okupljena po razlogu. */
export function groupFailures(failures: readonly UploadFailure[], names: readonly string[]): Array<{ error: string; names: string[] }> {
  const groups = new Map<string, string[]>();
  for (const { index, error } of failures) {
    groups.set(error, [...(groups.get(error) ?? []), names[index]]);
  }
  return [...groups].map(([error, group]) => ({ error, names: group }));
}

type WithId = { id: string };

/**
 * Dodaje učitanu fotografiju na kraj, ali ispred onih iz iste skupine koje su odabrane poslije nje:
 * uz dvije istodobne druga zna stići prije prve. `batch` pamti kojim su redom odabrane.
 */
export function insertUploaded<T extends WithId>(photos: readonly T[], photo: T, batch: ReadonlyMap<string, number>): T[] {
  const index = batch.get(photo.id) ?? Infinity;
  const place = photos.findIndex((item) => (batch.get(item.id) ?? -1) > index);
  return place === -1 ? [...photos, photo] : [...photos.slice(0, place), photo, ...photos.slice(place)];
}

/** Pomiče fotografiju za jedno mjesto; na rubu ostaje gdje jest. */
export function movePhoto<T extends WithId>(photos: readonly T[], id: string, step: -1 | 1): T[] {
  const from = photos.findIndex((photo) => photo.id === id);
  const to = from + step;
  const next = [...photos];
  if (from !== -1 && to >= 0 && to < photos.length) {
    [next[from], next[to]] = [next[to], next[from]];
  }
  return next;
}

/** Vraća fotografije u zadani redoslijed; one kojih u njemu nema ostaju na kraju. */
export function inOrder<T extends WithId>(photos: readonly T[], ids: readonly string[]): T[] {
  const place = new Map(ids.map((id, index) => [id, index]));
  return [...photos].sort((a, b) => (place.get(a.id) ?? Infinity) - (place.get(b.id) ?? Infinity) || 0);
}
