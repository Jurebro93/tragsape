import { describe, expect, it } from "vitest";
import { checkNewPassword, passwordErrorKey } from "@/lib/password";

describe("nova lozinka", () => {
  it("traži najmanje 12 znakova, najviše 72 bajta i dva ista upisa", () => {
    expect(checkNewPassword("kratka", "kratka")).toBe("short");
    expect(checkNewPassword("dovoljno duga lozinka", "dovoljno duga lozinka")).toBeNull();
    expect(checkNewPassword("dovoljno duga lozinka", "dovoljno duga lozinkA")).toBe("mismatch");
    // Hrvatska slova imaju dva bajta: 37 znakova „š” je 74 bajta.
    expect(checkNewPassword("š".repeat(37), "š".repeat(37))).toBe("long");
    expect(checkNewPassword("š".repeat(36), "š".repeat(36))).toBeNull();
  });

  it("greške Supabasea pretvara u poruke za korisnika", () => {
    expect(passwordErrorKey({ code: "weak_password" })).toBe("weak");
    expect(passwordErrorKey({ code: "same_password" })).toBe("same");
    expect(passwordErrorKey({ status: 429 })).toBe("rate");
    expect(passwordErrorKey({})).toBe("generic");
  });
});
