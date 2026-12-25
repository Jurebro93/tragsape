import { afterAll, describe, expect, it, vi } from "vitest";

/**
 * Nazivi na Livadi sjećanja (odluka vlasnika 25. 12. 2026.): cvijet, a ne trag; samo jedno ime mjesta; cvijet i
 * besplatni spomen su besplatni; ništa se ne obećava zauvijek. Vrijedi i za e-mail koji stiže nakon slanja.
 */

const mocks = vi.hoisted(() => ({ sendEmail: vi.fn() }));

vi.mock("next/cache", () => ({ cacheLife: vi.fn(), cacheTag: vi.fn() }));
vi.mock("@/server/email/send", async (original) => ({ ...(await original<typeof import("@/server/email/send")>()), sendEmail: mocks.sendEmail }));

import { livada } from "@/messages/hr/livada";
import { adminMeadow, meadow } from "@/messages/hr/meadow";
import { share } from "@/messages/hr/share";
import { createFlower } from "@/server/meadow";
import { adminClient } from "./helpers/supabase";

const email = `nazivi-${crypto.randomUUID().slice(0, 8)}@test.tragsape.local`;

function strings(value: unknown, path = ""): Array<[string, string]> {
  if (typeof value === "string") return [[path, value]];
  if (typeof value !== "object" || value === null) return [];
  return Object.entries(value).flatMap(([key, item]) => strings(item, path ? `${path}.${key}` : key));
}

const OLD_PLACE = /velik\p{L}* livad/iu;
/** Riječ „trag” smije ostati samo u imenu Trag šape. */
const hasTrail = (text: string) => /(^|[^\p{L}@])trag(?!sape)\p{L}*/iu.test(text.replace(/trag(a|u|om)? šape/giu, ""));

afterAll(async () => {
  await adminClient().from("meadow_flowers").delete().eq("email", email);
});

describe("Livada sjećanja: nazivi", () => {
  it("nigdje nema stare riječi „trag” ni drugog imena za isto mjesto", () => {
    expect([hasTrail("Ostavi trag"), hasTrail("Nema traga."), hasTrail("Livada na Tragu šape"), hasTrail("info@tragsape.com")]).toEqual([true, true, false, false]);
    for (const [path, text] of strings({ meadow, adminMeadow, livada, share })) {
      expect(text, path).not.toMatch(OLD_PLACE);
      expect(hasTrail(text), `${path}: ${text}`).toBe(false);
      expect(text, path).not.toMatch(/zauvijek/i);
    }
    expect(meadow.title).toBe(livada.title);
  });

  it("samo jedan naslov na stranici počinje s „Kako”", () => {
    const titles = [meadow.heading, meadow.explainTitle, meadow.latestTitle, livada.memorialsTitle, livada.examples.title, livada.about.title];
    expect(titles.filter((title) => /^kako/i.test(title))).toEqual([meadow.explainTitle]);
  });

  it("opis stranice, poruka i slika za dijeljenje kažu što je cvijet i da je besplatan", () => {
    for (const text of [livada.metaDescription, livada.shareImage.subtitle, share.texts.meadow]) {
      expect(text).toMatch(/cvijet nosi ime ljubimca kojeg više nema/i);
      expect(text).toMatch(/besplatno/i);
    }
    expect(livada.metaDescription.length).toBeLessThanOrEqual(160);
  });

  it("e-mail nakon slanja govori o cvijetu, a uz cvijet se sprema točan tekst privole koji je pisao u obrascu", async () => {
    mocks.sendEmail.mockResolvedValue(true);
    const placed = await createFlower({
      name: "Žućko",
      species: "pas",
      petal: "bijela",
      email,
      newsletter: false,
      anniversary: true,
      dedication: null,
      ipHash: "0".repeat(40),
    });
    if (placed === "limit") throw new Error("Neočekivano ograničenje.");
    const message = mocks.sendEmail.mock.calls[0][0] as { subject: string; text: string };
    expect(message.subject).toBe("Tvoj cvijet je na Livadi sjećanja");
    expect(message.text).toContain(`cvijet za ljubimca: Žućko, pod brojem ${placed.number}`);
    const plain = message.text.replace(/https?:\/\/\S+/g, "");
    expect(plain).not.toMatch(OLD_PLACE);
    expect(hasTrail(plain), plain).toBe(false);

    const { data } = await adminClient().from("meadow_flowers").select("consent_text").eq("email", email).single();
    expect(data?.consent_text).toBe(`${meadow.claim.consent} ${meadow.claim.anniversary}`);
  });
});
