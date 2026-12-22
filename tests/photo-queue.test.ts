import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  groupFailures,
  inOrder,
  insertUploaded,
  movePhoto,
  runUploadQueue,
  type SendResult,
} from "@/components/owner/photo-queue";

/**
 * Red za učitavanje više fotografija: najviše dvije istodobno, neuspjeh jedne ne prekida ostale, a
 * granica paketa i ograničenje učestalosti zaustavljaju slanje bez uzaludnih zahtjeva.
 */

type Plan = Record<string, { ms?: number; error?: string }>;

/** Pokreće red nad zamišljenim učitavanjem; `limit` je granica paketa, `existing` što spomen već ima. */
async function run(items: string[], options: { limit?: number; existing?: string[]; plan?: Plan } = {}) {
  const { limit = 50, existing = [], plan = {} } = options;
  let photos = existing.map((id) => ({ id }));
  const batch = new Map<string, number>();
  const sent: string[] = [];
  const progress: number[] = [];
  let active = 0;
  let most = 0;
  const failures = await runUploadQueue<string, string>({
    items,
    room: () => limit - photos.length,
    firstAlone: photos.length === 0,
    send: async (item): Promise<SendResult<string>> => {
      sent.push(item);
      active += 1;
      most = Math.max(most, active);
      await new Promise((resolve) => setTimeout(resolve, plan[item]?.ms ?? 5));
      active -= 1;
      const error = plan[item]?.error;
      if (error === "prekid") {
        throw new TypeError("Failed to fetch");
      }
      return error ? { error } : { added: item };
    },
    onAdded: (id, index) => {
      batch.set(id, index);
      photos = insertUploaded(photos, { id }, batch);
    },
    onProgress: (settled) => progress.push(settled),
  });
  return { failures, sent, most, progress, photos: photos.map((photo) => photo.id) };
}

describe("učitavanje više fotografija", () => {
  it("dvije idu istodobno, nikad više, a napredak broji svaku završenu", async () => {
    const items = ["a", "b", "c", "d", "e", "f", "g"];
    const result = await run(items, { existing: ["stara"] });
    expect(result.most).toBe(2);
    expect(result.sent).toEqual(items);
    expect(result.progress).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(result.failures).toEqual([]);
    expect(result.photos).toEqual(["stara", ...items]);
  });

  it("ostaje redoslijed odabira i kad sljedeća stigne prije prethodne", async () => {
    const result = await run(["a", "b", "c", "d"], { existing: ["stara"], plan: { a: { ms: 60 }, c: { ms: 40 } } });
    expect(result.photos).toEqual(["stara", "a", "b", "c", "d"]);
  });

  it("prva fotografija spomena ide sama jer postaje naslovna; ako ne prođe, sama ide sljedeća", async () => {
    let active = 0;
    const together: number[] = [];
    await runUploadQueue<string, string>({
      items: ["loša", "prva", "druga", "treća"],
      room: () => 50,
      firstAlone: true,
      send: async (item) => {
        active += 1;
        await new Promise((resolve) => setTimeout(resolve, 10));
        together.push(active);
        active -= 1;
        return item === "loša" ? { error: "type" } : { added: item };
      },
      onAdded: () => {},
      onProgress: () => {},
    });
    expect(together.slice(0, 2)).toEqual([1, 1]);
    expect(together[2]).toBe(2);
  });

  it("neuspjele ne prekidaju ostale i vraćaju se s razlogom, i kad veza pukne", async () => {
    const result = await run(["a", "b", "c", "d", "e"], {
      existing: ["stara"],
      plan: { b: { error: "type" }, d: { error: "prekid", ms: 1 } },
    });
    expect(result.photos).toEqual(["stara", "a", "c", "e"]);
    expect(result.failures).toEqual([
      { index: 1, error: "type" },
      { index: 3, error: "generic" },
    ]);
  });

  it("u besplatni spomen šalje samo koliko stane; ostale navodi, a neuspjela ne troši mjesto", async () => {
    const free = await run(["a", "b", "c", "d"], { limit: 2 });
    expect(free.sent).toEqual(["a", "b"]);
    expect(free.failures).toEqual([
      { index: 2, error: "limit" },
      { index: 3, error: "limit" },
    ]);

    const withBad = await run(["a", "b", "c", "d"], { limit: 2, plan: { b: { error: "type" } } });
    expect(withBad.sent).toEqual(["a", "b", "c"]);
    expect(withBad.photos).toEqual(["a", "c"]);
    expect(withBad.failures.map((failure) => failure.error)).toEqual(["type", "limit"]);
  });

  it("s jednim slobodnim mjestom ne šalje dvije istodobno", async () => {
    const result = await run(["a", "b"], { limit: 50, existing: Array.from({ length: 49 }, (_, index) => `s${index}`) });
    expect(result.most).toBe(1);
    expect(result.sent).toEqual(["a"]);
  });

  it("nakon ograničenja učestalosti više ne šalje, a preostale navodi s istim razlogom", async () => {
    const result = await run(["a", "b", "c", "d", "e"], { existing: ["stara"], plan: { b: { error: "rate", ms: 1 } } });
    expect(result.sent).toEqual(["a", "b"]);
    expect(result.photos).toEqual(["stara", "a"]);
    expect(result.failures.map((failure) => [failure.index, failure.error])).toEqual([
      [1, "rate"],
      [2, "rate"],
      [3, "rate"],
      [4, "rate"],
    ]);
  });

  it("imena neuspjelih stoje uz svoj razlog", () => {
    const names = ["more.heic", "park.jpg", "račun.pdf", "zima.jpg"];
    expect(
      groupFailures(
        [
          { index: 0, error: "nije slika" },
          { index: 2, error: "nije slika" },
          { index: 3, error: "prevelika" },
        ],
        names,
      ),
    ).toEqual([
      { error: "nije slika", names: ["more.heic", "račun.pdf"] },
      { error: "prevelika", names: ["zima.jpg"] },
    ]);
  });
});

describe("pomicanje fotografije", () => {
  const photos = ["a", "b", "c"].map((id) => ({ id }));
  const ids = (list: Array<{ id: string }>) => list.map((photo) => photo.id).join("");

  it("mijenja mjesto sa susjednom, a na rubu ostaje", () => {
    expect(ids(movePhoto(photos, "b", -1))).toBe("bac");
    expect(ids(movePhoto(photos, "b", 1))).toBe("acb");
    expect(ids(movePhoto(photos, "a", -1))).toBe("abc");
    expect(ids(movePhoto(photos, "c", 1))).toBe("abc");
    expect(ids(movePhoto(photos, "nema", 1))).toBe("abc");
    expect(ids(photos)).toBe("abc");
  });

  it("vraća spremljeni redoslijed, a novije ostavlja na kraju", () => {
    expect(ids(inOrder(photos, ["c", "a"]))).toBe("cab");
    expect(ids(inOrder(photos, []))).toBe("abc");
  });
});

describe("popis fotografija u obrascu", () => {
  it("mijenja se samo na jednom mjestu, da pomak i učitavanje ne vrate stari opis", () => {
    // Opis spremljen mimo `latest` nestao bi iz popisa pri sljedećem pomaku, a njegovo brisanje se tada
    // više ne bi poslalo jer obrazac misli da je opis već prazan.
    const source = readFileSync("src/components/wizard/photo-uploader.tsx", "utf8");
    expect(source.match(/\bsetPhotos\(/g)).toHaveLength(1);
    expect(source).toMatch(/latest\.current = next\(latest\.current\);\s+setPhotos\(latest\.current\);/);
  });
});
