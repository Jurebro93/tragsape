import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { channelOf } from "@/lib/statistics";
import { gift } from "@/messages/hr/gift";
import { petGallery } from "@/messages/hr/pet-gallery";
import { giftEmail } from "@/server/checkout/after-payment";

/** Poklon-kartica i ponuda ispod galerije (odluka vlasnika 27. 12. 2026.). */

const base = { code: "a".repeat(24), tier: "memorial" as const, recipientEmail: "ana@example.com", recipientName: "Ana", buyerName: "Marko", message: "Mislim na tebe.\nJavi se kad poželiš." };

describe("poklon-kartica u e-mailu", () => {
  it("nosi crtež, paket, imena i poruku, a sve bitno piše i bez slika", () => {
    const mail = giftEmail(base);
    if (process.env.KARTICA_DATOTEKA) writeFileSync(process.env.KARTICA_DATOTEKA, mail.html);
    expect(mail.html).toContain("/brand/poklon-kartica.png");
    expect(existsSync("public/brand/poklon-kartica.png")).toBe(true);
    for (const part of [gift.card.label, "Memorijal", "Ana", "Marko", "Mislim na tebe.", "Javi se kad poželiš.", `/poklon/${base.code}`]) expect(mail.html).toContain(part);
    for (const part of ["Ana", "Marko", "Mislim na tebe.", `/poklon/${base.code}`]) expect(mail.text).toContain(part);
    // Kod poklona je tajna: stoji samo u poveznici, nikad u adresi slike.
    expect(mail.html.match(/<img[^>]+>/g)?.join("")).not.toContain(base.code);
  });

  it("bez imena i poruke kartica nema praznih redaka ni navodnika", () => {
    const { html } = giftEmail({ ...base, recipientName: null, buyerName: null, message: null });
    expect(html).not.toContain(gift.card.to);
    expect(html).not.toContain(gift.card.from);
    expect(html).not.toContain("„”");
  });

  it("upisano se ispisuje kao tekst, nikad kao HTML", () => {
    const { html } = giftEmail({ ...base, recipientName: "<b>Ana</b>", message: '<img src=x onerror="alert(1)">' });
    expect(html).not.toContain("<b>Ana</b>");
    expect(html).not.toContain("<img src=x");
    expect(html).toContain("&lt;img src=x");
  });
});

describe("poklon bez prijave", () => {
  const page = readFileSync("src/app/poklon/page.tsx", "utf8");
  const form = readFileSync("src/components/gift/gift-form.tsx", "utf8");
  const action = readFileSync("src/app/poklon/actions.ts", "utf8");

  it("obrazac se vidi odmah, a adresu kupca pita samo onoga tko nema račun", () => {
    expect(page).not.toContain("EmailCodeForm");
    expect(page).toContain("askEmail={!viewer || viewer.isAnonymous}");
    expect(form).toContain('name="buyer_email"');
  });

  it("adresa prijavljenog kupca nikad ne dolazi iz obrasca, a nove sesije imaju ograničenje", () => {
    expect(action).toMatch(/if \(!viewer \|\| viewer\.isAnonymous\) \{\s+const buyer = emailSchema/);
    expect(action.indexOf("newSessionAllowed()")).toBeGreaterThan(0);
    expect(action.indexOf("newSessionAllowed()")).toBeLessThan(action.indexOf("await ensureViewer()"));
  });
});

describe("ponuda uz galeriju", () => {
  it("vodi na besplatni spomen, kod za popust i poklon, bez iznosa", () => {
    expect(petGallery.offers.items.map((item) => item.href)).toEqual(["/izradi", "/popust", "/poklon"]);
    expect(JSON.stringify(petGallery.offers)).not.toMatch(/\d\s*€|zauvijek/);
    expect(channelOf({ source: null, medium: null, campaign: null, iz: "galerija" })).toEqual({ channel: "gallery", detail: null });
  });

  it("uz fotografiju živog ljubimca se ne prikazuje", () => {
    expect(readFileSync("src/app/pokazi-ljubimca/[broj]/page.tsx", "utf8")).toContain("{photo.living ? null : <MemorialOffers stacked />}");
  });
});
