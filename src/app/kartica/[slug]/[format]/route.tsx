import { getPublicCard } from "@/server/og/public-card";
import { dailyIpHash, withinRateLimit } from "@/server/public/visitor";

/**
 * Kartica za društvene mreže: `objava` (4:5) ili `story` (9:16). Samo za javne memorijale;
 * privatni i „samo s linkom" ovdje ne postoje. Crtanje je skupo, pa se slika predmemorira na poslužitelju,
 * a preglednik je pri svakoj upotrebi provjeri (ETag), da promjena vidljivosti ili fotografije vrijedi odmah.
 */
export async function GET(request: Request, context: RouteContext<"/kartica/[slug]/[format]">) {
  const { slug, format } = await context.params;
  if (format !== "objava" && format !== "story") {
    return new Response(null, { status: 404 });
  }
  if (!(await withinRateLimit(`kartica:${dailyIpHash(request)}`, 600, 40))) {
    return new Response(null, { status: 429, headers: { "Retry-After": "600" } });
  }
  const card = await getPublicCard(slug, format);
  if (!card) {
    return new Response(null, { status: 404 });
  }
  const headers = { "Cache-Control": "no-cache", ETag: card.etag };
  if (request.headers.get("if-none-match") === card.etag) {
    return new Response(null, { status: 304, headers });
  }
  return new Response(card.png, {
    headers: {
      ...headers,
      "Content-Type": "image/png",
      "Content-Disposition": `inline; filename="trag-sape-${slug}-${format}.png"`,
    },
  });
}
