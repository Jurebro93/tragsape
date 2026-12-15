import { describe, expect, it } from "vitest";
import { detectInAppBrowser, externalBrowserUrl } from "@/lib/in-app-browser";

const fbAndroid = "Mozilla/5.0 (Linux; Android 14; SM-S911B) AppleWebKit/537.36 Chrome/120.0 Mobile Safari/537.36 [FB_IAB/FB4A;FBAV/440.0.0.0;]";
const igIphone = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_2 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Instagram 312.0.0";
const chrome = "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/120.0 Mobile Safari/537.36";

describe("preglednik unutar aplikacije", () => {
  it("prepoznaje Facebook i Instagram, ali ne obični preglednik", () => {
    expect(detectInAppBrowser(fbAndroid)).toBe("facebook");
    expect(detectInAppBrowser(igIphone)).toBe("instagram");
    expect(detectInAppBrowser(chrome)).toBeNull();
  });

  it("daje adresu za Chrome na Androidu i Safari na iPhoneu", () => {
    expect(externalBrowserUrl("https://tragsape.com/izradi?iz=fb", fbAndroid)).toMatch(/^intent:\/\/tragsape\.com\/izradi\?iz=fb#Intent;scheme=https;package=com\.android\.chrome;/);
    expect(externalBrowserUrl("https://tragsape.com/izradi", igIphone)).toBe("x-safari-https://tragsape.com/izradi");
    expect(externalBrowserUrl("https://tragsape.com/izradi", "Mozilla/5.0 (Windows NT 10.0)")).toBeNull();
  });
});
