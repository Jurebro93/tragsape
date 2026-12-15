import { describe, expect, it } from "vitest";
import { stripeKeyMode, validateSecrets } from "@/lib/secret-keys";

describe("Ključevi koje admin upisuje", () => {
  it("prima standardni i ograničeni Stripe ključ te webhook tajnu", () => {
    const result = validateSecrets({
      STRIPE_SECRET_KEY: "  rk_live_Abc123  ",
      STRIPE_WEBHOOK_SECRET: "whsec_Xyz789",
    });
    expect(result.invalid).toEqual([]);
    expect(result.values).toEqual({ STRIPE_SECRET_KEY: "rk_live_Abc123", STRIPE_WEBHOOK_SECRET: "whsec_Xyz789" });
    expect(validateSecrets({ STRIPE_SECRET_KEY: "sk_test_abc" }).invalid).toEqual([]);
  });

  it("prazna polja preskače, a neispravna odbija bez vraćanja vrijednosti", () => {
    expect(validateSecrets({ STRIPE_SECRET_KEY: "", STRIPE_WEBHOOK_SECRET: "  " })).toEqual({ values: {}, invalid: [] });
    const bad = validateSecrets({ STRIPE_SECRET_KEY: "pk_live_abc", STRIPE_WEBHOOK_SECRET: "whsec_a\nB=1" });
    expect(bad.invalid).toEqual(["STRIPE_SECRET_KEY", "STRIPE_WEBHOOK_SECRET"]);
    expect(bad.values).toEqual({});
  });

  it("ne prima polja koja nisu na popisu", () => {
    expect(validateSecrets({ SUPABASE_SECRET_KEY: "sb_secret_x" })).toEqual({ values: {}, invalid: [] });
  });

  it("razlikuje testni i stvarni način", () => {
    expect(stripeKeyMode("rk_live_x")).toBe("live");
    expect(stripeKeyMode("sk_live_x")).toBe("live");
    expect(stripeKeyMode("rk_test_x")).toBe("test");
    expect(stripeKeyMode("pk_live_x")).toBeNull();
  });
});
