import type { NextConfig } from "next";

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
    ];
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
