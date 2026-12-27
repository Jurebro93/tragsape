import { NextResponse } from "next/server";
import { parseGalleryNo } from "@/lib/pet-gallery";
import { listGallery } from "@/server/pet-gallery";

/** Sljedeća stranica galerije: fotografije iza broja `prije`, ili najnovije kad ga nema. */
export async function GET(request: Request) {
  const before = new URL(request.url).searchParams.get("prije");
  const no = parseGalleryNo(before);
  if (before !== null && no === null) {
    return NextResponse.json({ error: "invalid" }, { status: 400 });
  }
  // Predmemorija je na poslužitelju, gdje se povučena fotografija miče odmah; u pregledniku bi ostala.
  return NextResponse.json({ photos: await listGallery(no) }, { headers: { "Cache-Control": "no-store" } });
}
