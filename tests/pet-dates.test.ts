import { afterAll, describe, expect, it } from "vitest";
import { latestDay, yearsBetween } from "@/lib/format";
import { cleanupUsers, createDraft, createUser } from "./helpers/supabase";

/** Datum poznat samo po godini ili mjesecu u bazi je prvi dan razdoblja, ali znači cijelo razdoblje. */

afterAll(async () => {
  await cleanupUsers();
});

describe("datumi poznati samo djelomično", () => {
  it("zadnji dan razdoblja", () => {
    expect(latestDay("2020-01-01", "year")).toBe("2020-12-31");
    expect(latestDay("2020-02-01", "month")).toBe("2020-02-29");
    expect(latestDay("2021-12-01", "month")).toBe("2021-12-31");
    expect(latestDay("2020-05-10", "day")).toBe("2020-05-10");
  });

  it("godine života ispisuju se samo kad su sigurne", () => {
    expect(yearsBetween("2012-11-10", "2020-11-10")).toBe(8);
    expect(yearsBetween("2012-11-10", "2020-11-09")).toBe(7);
    // Navršenih je 7 ili 8, pa se ne tvrdi ništa.
    expect(yearsBetween("2012-11-10", "2020-01-01", "day", "year")).toBeNull();
    expect(yearsBetween("2012-01-01", "2020-01-01", "year", "year")).toBeNull();
    // Mjesec je dovoljan kad rođendan nije u njemu.
    expect(yearsBetween("2012-11-10", "2020-12-01", "day", "month")).toBe(8);
    expect(yearsBetween("2012-11-10", "2020-11-01", "day", "month")).toBeNull();
    expect(yearsBetween("2020-05-10", "2020-01-01", "day", "year")).toBeNull();
    expect(yearsBetween(null, "2020-01-01")).toBeNull();
  });

  it("baza prima rođenje i odlazak u istoj godini ili mjesecu, a odbija nemoguć redoslijed", async () => {
    const user = await createUser("datumi");
    const id = await createDraft(user.client, "Datumi");
    const save = async (birth: string, death: string, precision: string) =>
      (await user.client.from("memorials").update({ birth_date: birth, birth_precision: "day", death_date: death, death_precision: precision }).eq("id", id)).error;
    expect(await save("2020-05-10", "2020-01-01", "year")).toBeNull();
    expect(await save("2020-12-31", "2020-12-01", "month")).toBeNull();
    expect(await save("2020-02-29", "2020-02-01", "month")).toBeNull();
    expect(await save("2021-01-01", "2020-01-01", "year")).not.toBeNull();
    expect(await save("2021-01-01", "2020-12-01", "month")).not.toBeNull();
    expect(await save("2020-05-10", "2020-05-09", "day")).not.toBeNull();
  });
});
