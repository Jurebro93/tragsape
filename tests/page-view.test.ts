import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Meta Pixel i GA4 na stranici zahvale nakon plaćanja: objavljena pravila kažu da ondje ide samo
 * kupnja. Komponente se pozivaju kao funkcije, uz zamjenu za Reactove funkcije i preglednik.
 */

const mocks = vi.hoisted(() => ({ pathname: "/", fbq: vi.fn(), gtag: vi.fn() }));

vi.mock("next/navigation", () => ({ usePathname: () => mocks.pathname }));
vi.mock("react", async (importOriginal) => ({
  ...(await importOriginal<typeof import("react")>()),
  useEffect: (effect: () => void) => effect(),
  useSyncExternalStore: (_subscribe: unknown, read: () => unknown) => read(),
}));
vi.mock("@/components/consent/consent-store", () => ({ readConsent: () => "granted", subscribeConsent: () => () => undefined }));

let MetaPixel: () => null;
let GoogleAnalytics: () => null;
let trackPurchase: (orderId: string, totalCents: number) => void;
const flags: Record<string, unknown> = { fbq: mocks.fbq, gtag: mocks.gtag };

function visit(pathname: string, search = ""): void {
  mocks.pathname = pathname;
  flags.location = { pathname, search, hash: "", origin: "https://tragsape.test", href: `https://tragsape.test${pathname}${search}` };
  MetaPixel();
  GoogleAnalytics();
}

beforeAll(async () => {
  vi.stubEnv("NEXT_PUBLIC_META_PIXEL_ID", "123456789012345");
  vi.stubEnv("NEXT_PUBLIC_GA_MEASUREMENT_ID", "G-ABC123XYZ9");
  vi.stubGlobal("window", flags);
  vi.stubGlobal("document", { title: "Hvala" });
  ({ MetaPixel } = await import("@/components/consent/meta-pixel"));
  ({ GoogleAnalytics } = await import("@/components/consent/google-analytics"));
  ({ trackPurchase } = await import("@/components/consent/track-event"));
});

beforeEach(() => {
  mocks.fbq.mockClear();
  mocks.gtag.mockClear();
});

describe("pregled stranice", () => {
  it("na javnoj stranici ide i Meti i Googleu", () => {
    visit("/cjenik");
    expect(mocks.fbq).toHaveBeenCalledWith("track", "PageView");
    expect(mocks.gtag).toHaveBeenCalledWith("event", "page_view", expect.objectContaining({ page_path: "/cjenik" }));
  });

  it("na stranici zahvale ne ide, a kupnja i dalje prolazi", () => {
    visit("/naplata/uspjeh", "?n=oznaka-narudzbe");
    expect(mocks.fbq).not.toHaveBeenCalled();
    expect(mocks.gtag).not.toHaveBeenCalled();
    expect(flags["ga-disable-G-ABC123XYZ9"]).toBe(false);

    trackPurchase("oznaka-narudzbe", 4900);
    expect(mocks.fbq).toHaveBeenCalledWith("track", "Purchase", { value: 49, currency: "EUR" }, { eventID: "oznaka-narudzbe" });
    expect(mocks.gtag).toHaveBeenCalledWith("event", "purchase", { transaction_id: "oznaka-narudzbe", value: 49, currency: "EUR" });
  });

  it("na spomenu ne ide ništa, a GA4 je isključen", () => {
    visit("/spomen/medo-a1b2c3");
    expect(mocks.fbq).not.toHaveBeenCalled();
    expect(mocks.gtag).not.toHaveBeenCalled();
    expect(flags["ga-disable-G-ABC123XYZ9"]).toBe(true);
  });
});
