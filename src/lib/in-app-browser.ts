/**
 * Preglednik unutar aplikacije (Facebook, Messenger, Instagram): u njemu je biranje fotografija često
 * nespretno, a kolačići odvojeni od pravog preglednika. Čista logika, dijeli se s klijentom.
 */
export type InAppBrowser = "facebook" | "instagram" | null;

export function detectInAppBrowser(userAgent: string): InAppBrowser {
  if (/Instagram/i.test(userAgent)) return "instagram";
  if (/FBAN|FBAV|FB_IAB|FBIOS|FB4A|Messenger/i.test(userAgent)) return "facebook";
  return null;
}

/** Adresa koja istu stranicu otvara u pravom pregledniku: Chrome na Androidu, Safari na iPhoneu. */
export function externalBrowserUrl(url: string, userAgent: string): string | null {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }
  const rest = `${parsed.host}${parsed.pathname}${parsed.search}`;
  if (/Android/i.test(userAgent)) {
    return `intent://${rest}#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url=${encodeURIComponent(parsed.toString())};end`;
  }
  if (/iPhone|iPad|iPod/i.test(userAgent)) {
    return `x-safari-https://${rest}`;
  }
  return null;
}
