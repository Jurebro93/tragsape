/** Prostor za datoteke u Supabaseu: besplatni plan ima 1 GB, a upozorenje stiže na 700 MB. */
export const STORAGE_PLAN_BYTES = 1024 ** 3;
export const STORAGE_WARN_BYTES = 700 * 1024 ** 2;

const MB = 1024 ** 2;

/** „17 MB”, „0,4 MB”, „1,2 GB”: zaokruženo za čitanje, s hrvatskim decimalnim zarezom. */
export function formatBytes(bytes: number): string {
  if (bytes >= 1024 * MB) {
    return `${(bytes / (1024 * MB)).toLocaleString("hr-HR", { maximumFractionDigits: 1 })} GB`;
  }
  const mb = bytes / MB;
  return `${mb.toLocaleString("hr-HR", { maximumFractionDigits: mb < 10 ? 1 : 0 })} MB`;
}

/** Udio zauzetog prostora u postocima, zaokružen na cijeli broj (najmanje 1 % čim je išta zauzeto). */
export function usedPercent(bytes: number, limit = STORAGE_PLAN_BYTES): number {
  if (bytes <= 0) return 0;
  return Math.max(1, Math.round((bytes / limit) * 100));
}
