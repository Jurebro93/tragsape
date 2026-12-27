import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { NextConfig } from "next";

// Spojeni članci Vodiča: stara adresa trajno vodi na članak u koji je spojena (content/clanci/preusmjerenja.json).
const mergedFile: { aktivno: boolean; map: Record<string, string> } = JSON.parse(
  readFileSync(join(process.cwd(), "content", "clanci", "preusmjerenja.json"), "utf8"),
);
const mergedArticles = mergedFile.aktivno ? mergedFile.map : {};

type HeaderRule = Awaited<ReturnType<NonNullable<NextConfig["headers"]>>>[number];

/**
 * Stranice koje u adresi nose tajnu: ključ spomena, kod poklona ili popusta, pozivnicu ili ključ iz e-maila.
 * S njih se adresa ne šalje dalje, pa je ni mjerenje na sljedećoj stranici ne vidi u `document.referrer`.
 * Prijava je ovdje jer u `dalje` nosi adresu poklona ili pozivnice.
 */
const secretUrls: Array<Pick<HeaderRule, "source" | "has">> = [
  { source: "/s/:path*" },
  { source: "/poklon/:kod" },
  { source: "/pozivnica/:token" },
  { source: "/auth/potvrda" },
  { source: "/prijava/:path*" },
  { source: "/livada/potvrda" },
  { source: "/livada/moj" },
  { source: "/livada/podsjetnik-odjava" },
  { source: "/newsletter/potvrda" },
  { source: "/newsletter/odjava" },
  { source: "/pokazi-ljubimca/povuci" },
  { source: "/pokazi-ljubimca/moja/:path*" },
  { source: "/gesta", has: [{ type: "query", key: "k" }] },
  { source: "/izradi/:id/pregled", has: [{ type: "query", key: "kod" }] },
];

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  // Jezik sadržaja i u zaglavlju odgovora, uz lang="hr" u HTML-u.
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "Content-Language", value: "hr" },
          // Preglednik nakon prvog posjeta ide samo na HTTPS, pa se kolačić sesije ne može presresti.
          { key: "Strict-Transport-Security", value: "max-age=31536000" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          // Stranice se ne prikazuju u tuđem okviru (zaštita od podmetnutih klikova, npr. u adminu).
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        ],
      },
      // Zadnje podudaranje pobjeđuje, pa ovo mora ostati iza općeg pravila.
      ...secretUrls.map((match) => ({ ...match, headers: [{ key: "Referrer-Policy", value: "no-referrer" }] })),
    ];
  },
  async redirects() {
    return Object.entries(mergedArticles).map(([from, to]) => ({
      source: `/vodic/${from}`,
      destination: `/vodic/${to}`,
      permanent: true,
    }));
  },
  partialPrefetching: true,
  experimental: {
    // Dokaz o isplati donacije (do 10 MB) učitava se poslužiteljskom akcijom; zadano je 1 MB.
    serverActions: { bodySizeLimit: "11mb" },
    // Fotografije (do 12 MB) prolaze kroz proxy.ts, koji tijelo zahtjeva inače reže na 10 MB.
    proxyClientMaxBodySize: "13mb",
    // Render pri izgradnji vidi 47 jezgri, pa je s toliko procesa za statične stranice potrošio svih
    // 8 GB memorije (1. i 2. 12. 2026.). Osam procesa je dovoljno brzo i sigurno.
    // Na manjem poslužitelju (Hetzner, 4 GB) broj se smanjuje varijablom BUILD_CPUS.
    cpus: Number(process.env.BUILD_CPUS) || 8,
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
