import "server-only";
import { MAX_UPLOAD_BYTES } from "@/server/memorials/photos";

/**
 * Obrazac s jednom fotografijom: čitanje tijela s granicom. Dijele ga učitavanje uz spomen
 * (`/api/fotografije`) i slanje fotografije za objavu (`/api/pokazi-ljubimca`).
 */

/** Obrazac nosi sliku i nekoliko kratkih polja; ovo je prostor za njih i za granice dijelova obrasca. */
const FORM_OVERHEAD_BYTES = 64 * 1024;
const MAX_BODY_BYTES = MAX_UPLOAD_BYTES + FORM_OVERHEAD_BYTES;

/** Zahtjev koji već u zaglavlju kaže da je prevelik; odbija se prije svega ostalog. */
export function declaresTooLarge(request: Request): boolean {
  const declared = Number(request.headers.get("content-length") ?? "");
  return Number.isFinite(declared) && declared > MAX_BODY_BYTES;
}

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

/** Polja obrasca, ili null za preveliko tijelo. Baca grešku ako tijelo nije obrazac. */
export async function readPhotoForm(request: Request): Promise<FormData | null> {
  const body = await readBody(request, MAX_BODY_BYTES);
  if (!body) {
    return null;
  }
  return new Response(body, { headers: { "content-type": request.headers.get("content-type") ?? "" } }).formData();
}
