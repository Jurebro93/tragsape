import { describe, expect, it } from "vitest";
import { formatBytes, STORAGE_PLAN_BYTES, STORAGE_WARN_BYTES, usedPercent } from "@/lib/storage-usage";

describe("zauzeće prostora", () => {
  it("piše megabajte i gigabajte hrvatski", () => {
    expect(formatBytes(17 * 1024 ** 2)).toBe("17 MB");
    expect(formatBytes(0.4 * 1024 ** 2)).toBe("0,4 MB");
    expect(formatBytes(1.25 * 1024 ** 3)).toBe("1,3 GB");
  });

  it("postotak je cijeli broj, a mali, ali postojeći zauzeti prostor nije 0 %", () => {
    expect(usedPercent(0)).toBe(0);
    expect(usedPercent(1024)).toBe(1);
    expect(usedPercent(STORAGE_PLAN_BYTES / 2)).toBe(50);
    expect(STORAGE_WARN_BYTES).toBeLessThan(STORAGE_PLAN_BYTES);
  });
});
