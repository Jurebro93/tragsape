import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Godišnji podsjetnici s Livade sjećanja: svatko kome je danas dan dobiva točno jednu poruku, i kad ih je više
 * nego što API vrati u jednom odgovoru (1000 redaka), kad posao krene dvaput i kad slanje ne uspije.
 * E-mail se ovdje ne šalje stvarno.
 */

const mocks = vi.hoisted(() => ({ sendEmail: vi.fn() }));

vi.mock("next/cache", () => ({ cacheLife: vi.fn(), cacheTag: vi.fn() }));
vi.mock("@/server/email/send", () => ({ renderEmail: () => ({ html: "", text: "" }), sendEmail: mocks.sendEmail }));

import { sendDueAnniversaries } from "@/server/meadow";
import { adminClient } from "./helpers/supabase";

const admin = adminClient();
const run = crypto.randomUUID().slice(0, 8);
const domain = `${run}.godisnjica.tragsape.local`;
// Datumi daleko u prošlosti: nijednom drugom tragu u bazi tada nije dan.
const PLACED = "2001-03-10T10:00:00Z";
const DAY = new Date("2002-03-10T10:00:00Z");
const TOTAL = 1003;

/** Vidljivi tragovi s podsjetnikom; brojevi su visoki i izvan niza, da se brojevi stvarnih tragova ne pomaknu. */
async function addFlowers(count: number, prefix: string, change: (index: number) => Record<string, unknown> = () => ({})) {
  const base = 900_000_000_000 + Math.floor(Math.random() * 1_000_000_000);
  const { error } = await admin.from("meadow_flowers").insert(
    Array.from({ length: count }, (_, index) => ({
      number: base + index,
      zone_index: base + index,
      name: "Godišnjica",
      species: "pas",
      petal: "teal",
      status: "visible",
      email: `${prefix}${index}@${domain}`,
      consent_text: "test",
      anniversary_opt_in: true,
      confirmed_at: PLACED,
      email_confirmed_at: PLACED,
      ...change(index),
    })),
  );
  expect(error).toBeNull();
}

const recipients = () => mocks.sendEmail.mock.calls.map(([message]) => message.to as string).filter((to) => to.endsWith(domain));

beforeEach(() => {
  mocks.sendEmail.mockReset().mockResolvedValue(true);
});

afterAll(async () => {
  await admin.from("meadow_flowers").delete().like("email", `%@${domain}`);
});

describe("godišnji podsjetnici s livade", () => {
  it("stižu svima i kad ih je više od jedne stranice, a ponovni poziv istog dana ne šalje ništa", async () => {
    // Skriven trag i trag bez potvrđene adrese ne dobivaju podsjetnik.
    await addFlowers(TOTAL, "", (index) => ({
      status: index === 0 ? "hidden" : "visible",
      email_confirmed_at: index === 1 ? null : PLACED,
    }));

    const sent = await sendDueAnniversaries(DAY);
    const got = recipients();
    expect(new Set(got).size).toBe(TOTAL - 2);
    expect(got).toHaveLength(TOTAL - 2);
    expect(got).not.toContain(`0@${domain}`);
    expect(got).not.toContain(`1@${domain}`);
    expect(sent).toBe(mocks.sendEmail.mock.calls.length);

    mocks.sendEmail.mockClear();
    await sendDueAnniversaries(DAY);
    expect(recipients()).toEqual([]);
  }, 120_000);

  it("dva istodobna poziva ne šalju dvaput, a odjavljen u međuvremenu ne dobiva ništa", async () => {
    await addFlowers(6, "istodobno-");
    mocks.sendEmail.mockImplementation(async () => {
      await admin.from("meadow_flowers").update({ anniversary_opt_in: false }).eq("email", `istodobno-odjava@${domain}`);
      return true;
    });
    await addFlowers(1, "", () => ({ id: "ffffffff-ffff-4fff-bfff-" + run + "ffff", email: `istodobno-odjava@${domain}` }));
    await Promise.all([sendDueAnniversaries(DAY), sendDueAnniversaries(DAY)]);
    expect(recipients().sort()).toEqual(Array.from({ length: 6 }, (_, index) => `istodobno-${index}@${domain}`));
  });

  it("neposlana poruka se javlja kao greška i odlazi sljedećim pozivom istog dana", async () => {
    await addFlowers(2, "kvar-");
    mocks.sendEmail.mockImplementation(async ({ to }) => to !== `kvar-0@${domain}`);
    await expect(sendDueAnniversaries(DAY)).rejects.toThrow("nisu poslani: 1");
    expect(recipients().sort()).toEqual([0, 1].map((index) => `kvar-${index}@${domain}`));

    mocks.sendEmail.mockReset().mockResolvedValue(true);
    await sendDueAnniversaries(DAY);
    expect(recipients()).toEqual([`kvar-0@${domain}`]);
  });
});
