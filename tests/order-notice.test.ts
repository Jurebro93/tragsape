import { describe, expect, it } from "vitest";
import { buildOrderNotice, buildOrderReceipt, issueReasons, noticeLineLabel } from "@/lib/order-notice";
import { checkout } from "@/messages/hr/checkout";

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

describe("potvrda kupcu", () => {
  const order = {
    id: "5b0f1f6e-0000-4000-8000-000000000001",
    email: "kupac@example.com",
    totalCents: 1900,
    discountCents: 0,
    promoCode: null,
    paidAt: "2026-12-15T15:05:00Z",
    waiverAt: "2026-12-15T15:01:00Z",
  };
  const line = { kind: "memorial", productKey: "memorial", meta: {}, memorialName: "Nicky" };

  it("navodi samo ono što je zapisano uz narudžbu", () => {
    expect(buildOrderReceipt(order, [line], [], "https://test.local")).toEqual([
      checkout.receipt.intro,
      "Kupljeno: Memorijal (spomen „Nicky”)",
      "Plaćeno: 19,00\u00a0€",
      "Datum: 15. prosinca 2026. u 16:05",
      `Oznaka narudžbe: ${order.id}`,
      "Pristanak na početak isporuke zabilježen je 15. prosinca 2026. u 16:01: isporuka digitalnog sadržaja počinje odmah, čime prestaje pravo na jednostrani raskid ugovora.",
      "Ovo je potvrda kupnje, a ne račun.",
    ]);
  });

  it("bez zabilježenog pristanka ga ne navodi, a popust bez koda ostaje popust", () => {
    const paragraphs = buildOrderReceipt({ ...order, waiverAt: null, totalCents: 1330, discountCents: 570 }, [line], [], "https://test.local");
    expect(paragraphs.join(" ")).not.toContain("Pristanak");
    expect(paragraphs).toContain("Plaćeno: 13,30\u00a0€ (popust 5,70\u00a0€)");
  });

  it("u servisnoj poruci nema ponude ni poziva na kupnju", () => {
    expect(JSON.stringify(checkout.receipt)).not.toMatch(/ponud|isprobaj|nadogradi|pogledaj i|uštedi|cjenik/i);
  });
});

describe("razlozi dojave o plaćanju", () => {
  it("prepoznaje svaki razlog koji webhook zapiše, a za nepoznat ništa ne izmišlja", () => {
    const { reasons } = checkout.issueNotice;
    expect(issueReasons("issues: memorial_not_free:abc, upgrade_not_applied:def")).toEqual([reasons.memorial_not_free, reasons.upgrade_not_applied]);
    expect(issueReasons("amount_mismatch: plaćeno 1 eur, narudžba 1900 eur")).toEqual([reasons.amount_mismatch]);
    expect(issueReasons("paid_but_order_expired")).toEqual([reasons.paid_but_order]);
    expect(issueReasons("nešto novo")).toEqual([]);
  });
});
