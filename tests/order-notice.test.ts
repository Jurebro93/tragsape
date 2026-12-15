import { describe, expect, it } from "vitest";
import { buildOrderNotice, noticeLineLabel } from "@/lib/order-notice";

describe("obavijest o plaćenoj narudžbi", () => {
  it("navodi iznos, kod s popustom, stavke sa spomenom, kupca i vrijeme u zagrebačkoj zoni", () => {
    const notice = buildOrderNotice(
      { email: "kupac@example.com", totalCents: 1330, discountCents: 570, promoCode: "SPOMEN30", paidAt: "2026-12-15T15:05:00Z" },
      [
        { kind: "memorial", productKey: "memorial", meta: {}, memorialName: "Nicky" },
        { kind: "gesture", productKey: "gesture_30d", meta: { kind: "svijeca" }, memorialName: null },
      ],
    );
    expect(notice.subject).toBe("Nova plaćena narudžba: 13,30 €");
    expect(notice.paragraphs).toEqual([
      "Iznos: 13,30 € (kod SPOMEN30, popust 5,70 €)",
      "Stavke: Memorijal (spomen „Nicky”), Svijeća, 30 dana",
      "Kupac: kupac@example.com",
      expect.stringMatching(/^Plaćeno: 15\. prosinca 2026\. u 16:05$/),
    ]);
  });

  it("bez koda i bez adrese kupca", () => {
    const notice = buildOrderNotice({ email: null, totalCents: 1900, discountCents: 0, promoCode: null, paidAt: null }, [
      { kind: "gift", productKey: "memorial", meta: {}, memorialName: null },
    ]);
    expect(notice.paragraphs).toEqual(["Iznos: 19,00 €", "Stavke: Poklon: Memorijal", "Kupac: adresa nije zabilježena"]);
  });

  it("nepoznata stavka ostaje pod svojim ključem", () => {
    expect(noticeLineLabel({ kind: "memorial", productKey: "nesto_novo", meta: null, memorialName: null })).toBe("nesto_novo");
  });
});
