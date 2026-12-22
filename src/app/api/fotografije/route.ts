import { revalidateTag } from "next/cache";
import { NextResponse } from "next/server";
import { getViewer } from "@/server/auth";
import {
  MAX_UPLOAD_BYTES,
  MEDIA_BUCKET,
  processPhoto,
  removePhotoFiles,
  variantPath,
} from "@/server/memorials/photos";
import { dailyIpHash, withinRateLimit } from "@/server/public/visitor";
import { createSessionClient } from "@/server/supabase/session";

/** Obrazac nosi sliku i nekoliko kratkih polja; ovo je prostor za njih i za granice dijelova obrasca. */
const FORM_OVERHEAD_BYTES = 64 * 1024;
const MAX_BODY_BYTES = MAX_UPLOAD_BYTES + FORM_OVERHEAD_BYTES;

/** Memorijal ima najviše 50 fotografija, pa je ovo dovoljno i uz ponovljene pokušaje. */
const UPLOADS_PER_USER_PER_HOUR = 120;
/** Više računa iza iste adrese (obitelj, mobilna mreža), ali ne neograničen broj anonimnih sesija. */
const UPLOADS_PER_IP_PER_HOUR = 240;

/**
 * Čita tijelo zahtjeva do zadane granice. Zaglavlje Content-Length može izostati ili lagati, pa se
 * bajtovi broje dok stižu i čitanje se prekida čim prijeđu granicu. Vraća null za preveliko tijelo.
 */
async function readBody(request: Request, maxBytes: number): Promise<Uint8Array<ArrayBuffer> | null> {
  const reader = request.body?.getReader();
  if (!reader) {
    return new Uint8Array(new ArrayBuffer(0));
  }
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) {
      break;
    }
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel().catch(() => {});
      return null;
    }
    chunks.push(value);
  }
  const body = new Uint8Array(new ArrayBuffer(total));
  let offset = 0;
  for (const chunk of chunks) {
    body.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return body;
}

/**
 * Učitavanje fotografije. Sve radi korisnikova sesija: RLS odlučuje smije li uređivati
 * memorijal, a baza provjerava ograničenje broja fotografija po paketu.
 *
 * Obrada slike je najskuplji korak na poslužitelju, pa do nje dolazi samo zahtjev koji je prošao
 * sve jeftine provjere, ovim redom: sesija, veličina, učestalost, pravo uređivanja i granica paketa.
 * Sesiju može otvoriti i anonimni posjetitelj, zato sama sesija nije dovoljna.
 */
export async function POST(request: Request) {
  const viewer = await getViewer();
  if (!viewer) {
    return NextResponse.json({ error: "auth" }, { status: 401 });
  }
  const declared = Number(request.headers.get("content-length") ?? "");
  if (Number.isFinite(declared) && declared > MAX_BODY_BYTES) {
    return NextResponse.json({ error: "size" }, { status: 413 });
  }
  const allowed =
    (await withinRateLimit(`fotografije:${viewer.id}`, 3600, UPLOADS_PER_USER_PER_HOUR)) &&
    (await withinRateLimit(`fotografije-ip:${dailyIpHash(request)}`, 3600, UPLOADS_PER_IP_PER_HOUR));
  if (!allowed) {
    return NextResponse.json({ error: "rate" }, { status: 429 });
  }

  let form: FormData;
  try {
    const body = await readBody(request, MAX_BODY_BYTES);
    if (!body) {
      return NextResponse.json({ error: "size" }, { status: 413 });
    }
    form = await new Response(body, {
      headers: { "content-type": request.headers.get("content-type") ?? "" },
    }).formData();
  } catch {
    return NextResponse.json({ error: "generic" }, { status: 400 });
  }
  const memorialId = String(form.get("memorialId") ?? "");
  const file = form.get("file");
  if (!/^[0-9a-f-]{36}$/i.test(memorialId) || !(file instanceof File)) {
    return NextResponse.json({ error: "generic" }, { status: 400 });
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    return NextResponse.json({ error: "size" }, { status: 413 });
  }

  // Pravo i granica prije obrade: tuđi spomen ili pun paket ne smiju potrošiti procesor.
  // Okidač u bazi pri upisu retka ostaje konačna provjera (dva istodobna zahtjeva).
  const supabase = await createSessionClient();
  const { data: check, error: checkError } = await supabase.rpc("photo_upload_check", { p_memorial_id: memorialId });
  if (checkError || check === "forbidden") {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }
  if (check !== "ok") {
    return NextResponse.json({ error: "limit" }, { status: 409 });
  }

  let processed;
  try {
    processed = await processPhoto(Buffer.from(await file.arrayBuffer()));
  } catch {
    return NextResponse.json({ error: "type" }, { status: 415 });
  }

  const photoId = crypto.randomUUID();
  const storagePath = `${memorialId}/${photoId}`;

  // Redak ide prvi: ako korisnik nema pravo ili je dosegnuto ograničenje, ništa se ne učitava.
  const { data: maxRow } = await supabase
    .from("memorial_photos")
    .select("sort_order")
    .eq("memorial_id", memorialId)
    .order("sort_order", { ascending: false })
    .limit(1);
  const sortOrder = (maxRow?.[0]?.sort_order ?? -1) + 1;
  const { error: insertError } = await supabase.from("memorial_photos").insert({
    id: photoId,
    memorial_id: memorialId,
    storage_path: storagePath,
    width: processed.width,
    height: processed.height,
    sort_order: sortOrder,
    created_by: viewer.id,
  });
  if (insertError) {
    const limit = insertError.message.includes("photo_limit");
    return NextResponse.json({ error: limit ? "limit" : "forbidden" }, { status: limit ? 409 : 403 });
  }
  // Lijevak: prva fotografija; baza bilježi korak jednom po spomenu.
  await supabase.rpc("track_funnel", { p_name: "photo_added", p_memorial_id: memorialId });

  for (const item of processed.files) {
    const { error } = await supabase.storage
      .from(MEDIA_BUCKET)
      .upload(variantPath(storagePath, item.variant), item.data, { contentType: "image/webp", upsert: false });
    if (error) {
      await removePhotoFiles(supabase, storagePath);
      await supabase.from("memorial_photos").delete().eq("id", photoId);
      return NextResponse.json({ error: "generic" }, { status: 500 });
    }
  }

  // Prva fotografija postaje naslovna.
  const { data: memorial } = await supabase
    .from("memorials")
    .select("id, slug, status, cover_photo_id")
    .eq("id", memorialId)
    .maybeSingle();
  let isCover = false;
  if (memorial && memorial.cover_photo_id === null) {
    // Uvjet stoji i u upisu: od dva istodobna učitavanja naslovnu postavlja samo jedno.
    const { data: covered } = await supabase
      .from("memorials")
      .update({ cover_photo_id: photoId })
      .eq("id", memorialId)
      .is("cover_photo_id", null)
      .select("id");
    isCover = (covered ?? []).length > 0;
  }
  if (memorial && memorial.status === "published") {
    // Vlasnik spomen otvara odmah nakon učitavanja, pa stara stranica ne smije poslužiti ni jednom.
    revalidateTag(`memorial:${memorial.id}`, { expire: 0 });
    revalidateTag(`memorial-slug:${memorial.slug}`, { expire: 0 });
    if (isCover) {
      // Naslovna fotografija stoji i na Livadi, a o njoj ovisi i je li spomen u sitemapu.
      revalidateTag("livada", { expire: 0 });
      revalidateTag("sitemap", { expire: 0 });
    }
  }

  return NextResponse.json({
    photo: {
      id: photoId,
      caption: null,
      width: processed.width,
      height: processed.height,
      sortOrder,
      kind: "photo",
    },
    isCover,
  });
}
