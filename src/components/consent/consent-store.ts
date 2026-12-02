"use client";

import { CONSENT_EVENT, CONSENT_KEY, parseConsent, type Consent } from "@/lib/consent";

export function subscribeConsent(callback: () => void): () => void {
  window.addEventListener("storage", callback);
  window.addEventListener(CONSENT_EVENT, callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener(CONSENT_EVENT, callback);
  };
}

export function readConsent(): Consent | null {
  try {
    return parseConsent(window.localStorage.getItem(CONSENT_KEY));
  } catch {
    return null;
  }
}

/** Sprema izbor; povlačenje privole briše Metine i Googleove kolačiće i učitava stranicu ispočetka. */
export function saveConsent(value: Consent | null): void {
  const previous = readConsent();
  try {
    if (value) {
      window.localStorage.setItem(CONSENT_KEY, value);
    } else {
      window.localStorage.removeItem(CONSENT_KEY);
    }
  } catch {
    // Bez pohrane izbor vrijedi do kraja posjeta.
  }
  if (previous === "granted" && value !== "granted") {
    const googleCookies = document.cookie
      .split(";")
      .map((part) => part.trim().split("=")[0])
      .filter((name) => name === "_ga" || name.startsWith("_ga_"));
    for (const name of ["_fbp", "_fbc", ...googleCookies]) {
      document.cookie = `${name}=; Max-Age=0; path=/; domain=.${window.location.hostname.replace(/^www\./, "")}`;
      document.cookie = `${name}=; Max-Age=0; path=/`;
    }
    window.location.reload();
    return;
  }
  window.dispatchEvent(new Event(CONSENT_EVENT));
}
