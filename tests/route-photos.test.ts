import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Client } from "./helpers/supabase";

/**
 * Ruta /slike/[id]/[variant] nad lokalnom bazom i pohranom: fotografiju dobiva samo onaj kome RLS
 * pokaže redak (javni spomen svatko, „samo s poveznicom” uz ključ, privatni i nacrt samo član), a
 * u dijeljenu predmemoriju smiju samo slike javnih, objavljenih spomena.
 */

const session: { client: Client | null } = { client: null };

vi.mock("@/server/supabase/session", async () => {
  const { anonClient } = await import("./helpers/supabase");
  return {
    createSessionClient: async (options: { shareKey?: string | null } = {}) =>
      session.client ?? anonClient(options.shareKey ?? undefined),
  };
});

import { GET } from "@/app/slike/[id]/[variant]/route";
import { publishedMemorial, type TestMemorial } from "./helpers/public-routes";
import { adminClient, cleanupUsers, createDraft, createUser, type TestUser } from "./helpers/supabase";

const BUCKET = "memorial-media";
const BYTES = new Uint8Array([82, 73, 70, 70, 1, 2, 3, 4, 87, 69, 66, 80]);
const admin = adminClient();
const storedPaths: string[] = [];
let owner: TestUser;
let stranger: TestUser;
let open: TestMemorial;
let unlisted: TestMemorial;
let closed: TestMemorial;
const photos: Record<"open" | "unlisted" | "closed" | "draft", string> = { open: "", unlisted: "", closed: "", draft: "" };
let draftId: string;

/** Redak fotografije i datoteke u pohrani, kao nakon učitavanja; `variants` određuje koje inačice postoje. */
async function addPhoto(memorialId: string, variants: string[] = ["thumb", "medium", "full"]): Promise<string> {
  const id = crypto.randomUUID();
  const storagePath = `${memorialId}/${id}`;
  for (const variant of variants) {
    const path = `${storagePath}/${variant}.webp`;
    const { error } = await admin.storage.from(BUCKET).upload(path, BYTES, { contentType: "image/webp" });
    if (error) {
      throw new Error(`Datoteka nije spremljena: ${error.message}`);
    }
    storedPaths.push(path);
  }
  const { data, error } = await admin
    .from("memorial_photos")
    .insert({ id, memorial_id: memorialId, storage_path: storagePath, created_by: owner.id })
    .select("id")
    .single();
  if (error || !data) {
    throw new Error(`Fotografija nije upisana: ${error?.message}`);
  }
  return data.id;
}

async function image(id: string, variant = "thumb", query = "") {
  const response = await GET(new Request(`http://localhost/slike/${id}/${variant}${query}`), {
    params: Promise.resolve({ id, variant }),
  });
  const body = new Uint8Array(await response.arrayBuffer());
  return {
    status: response.status,
    cache: response.headers.get("cache-control"),
    type: response.headers.get("content-type"),
    bytes: body.length,
  };
}

const PUBLIC_CACHE = "public, max-age=86400, s-maxage=3600";
const PRIVATE_CACHE = "private, no-store";

beforeAll(async () => {
  owner = await createUser("slike-vlasnik");
  stranger = await createUser("slike-stranac");
  open = await publishedMemorial(owner, "public");
  unlisted = await publishedMemorial(owner, "unlisted");
  closed = await publishedMemorial(owner, "private");
  draftId = await createDraft(owner.client, "Nacrt");
  photos.open = await addPhoto(open.id);
  photos.unlisted = await addPhoto(unlisted.id);
  photos.closed = await addPhoto(closed.id);
  photos.draft = await addPhoto(draftId);
});

beforeEach(() => {
  session.client = null;
});

afterAll(async () => {
  if (storedPaths.length > 0) {
    await admin.storage.from(BUCKET).remove(storedPaths);
  }
  await cleanupUsers();
});

describe("/slike: neispravan unos", () => {
  it("oznaka koja nije UUID, nepoznata inačica i nepostojeća fotografija daju 404 bez sadržaja", async () => {
    expect(await image("../../etc/passwd")).toMatchObject({ status: 404, bytes: 0 });
    expect(await image(photos.open, "original")).toMatchObject({ status: 404, bytes: 0 });
    expect(await image(photos.open, "../full")).toMatchObject({ status: 404, bytes: 0 });
    expect(await image(crypto.randomUUID())).toMatchObject({ status: 404, bytes: 0 });
  });

  it("redak bez datoteke u pohrani daje 404, ne grešku poslužitelja", async () => {
    const id = await addPhoto(open.id, ["thumb"]);
    expect((await image(id, "thumb")).status).toBe(200);
    expect(await image(id, "full")).toMatchObject({ status: 404, bytes: 0 });
  });
});

describe("/slike: javni spomen", () => {
  it("svatko dobiva sliku, u svim inačicama, i smije u dijeljenu predmemoriju", async () => {
    for (const variant of ["thumb", "medium", "full"]) {
      expect(await image(photos.open, variant)).toEqual({ status: 200, cache: PUBLIC_CACHE, type: "image/webp", bytes: BYTES.length });
    }
  });

  it("nakon povlačenja spomena posjetitelj više ne dobiva sliku, a vlasnik je dobiva bez dijeljene predmemorije", async () => {
    const withdrawn = await publishedMemorial(owner, "public", "Povučen");
    const id = await addPhoto(withdrawn.id);
    expect((await image(id)).status).toBe(200);
    expect((await owner.client.rpc("unpublish_memorial", { p_id: withdrawn.id })).error).toBeNull();
    expect(await image(id)).toMatchObject({ status: 404, bytes: 0 });
    session.client = owner.client;
    expect(await image(id)).toMatchObject({ status: 200, cache: PRIVATE_CACHE });
  });
});

describe("/slike: nejavni spomeni", () => {
  it("nacrt: posjetitelj i tuđi račun dobivaju 404; vlasnik sliku dobiva bez dijeljene predmemorije", async () => {
    expect(await image(photos.draft)).toMatchObject({ status: 404, bytes: 0 });
    session.client = stranger.client;
    expect(await image(photos.draft)).toMatchObject({ status: 404, bytes: 0 });
    session.client = owner.client;
    expect(await image(photos.draft)).toMatchObject({ status: 200, cache: PRIVATE_CACHE, bytes: BYTES.length });
  });

  it("„samo s poveznicom”: bez ključa i s krivim ključem 404; s ključem slika, ali nikad u dijeljenoj predmemoriji", async () => {
    expect(await image(photos.unlisted)).toMatchObject({ status: 404, bytes: 0 });
    expect(await image(photos.unlisted, "full", `?k=${"0".repeat(32)}`)).toMatchObject({ status: 404, bytes: 0 });
    // Ključ drugog spomena ne otvara ovaj.
    expect(await image(photos.unlisted, "full", `?k=${closed.shareKey}`)).toMatchObject({ status: 404, bytes: 0 });
    expect(await image(photos.unlisted, "full", `?k=${unlisted.shareKey}`)).toEqual({
      status: 200,
      cache: PRIVATE_CACHE,
      type: "image/webp",
      bytes: BYTES.length,
    });
  });

  it("privatni spomen: ni posjetitelj, ni tuđi račun, ni ključ ne otvaraju sliku; vlasnik je dobiva", async () => {
    expect(await image(photos.closed)).toMatchObject({ status: 404, bytes: 0 });
    expect(await image(photos.closed, "thumb", `?k=${closed.shareKey}`)).toMatchObject({ status: 404, bytes: 0 });
    session.client = stranger.client;
    expect(await image(photos.closed)).toMatchObject({ status: 404, bytes: 0 });
    session.client = owner.client;
    expect(await image(photos.closed)).toMatchObject({ status: 200, cache: PRIVATE_CACHE, bytes: BYTES.length });
  });

  it("redak u vlastitom nacrtu s podmetnutom putanjom ne otvara tuđu privatnu fotografiju", async () => {
    const ownDraft = await createDraft(stranger.client, "Podmetnuti");
    const planted = await stranger.client
      .from("memorial_photos")
      .insert({ memorial_id: ownDraft, storage_path: `${closed.id}/${photos.closed}`, created_by: stranger.id })
      .select("id")
      .single();
    expect(planted.error).toBeNull();
    session.client = stranger.client;
    expect(await image(planted.data!.id, "full")).toMatchObject({ status: 404, bytes: 0 });
  });

  it("spomen koji je admin sakrio ne daje sliku posjetitelju", async () => {
    const hidden = await publishedMemorial(owner, "public", "Sakriven");
    const id = await addPhoto(hidden.id);
    expect((await image(id)).status).toBe(200);
    expect((await admin.from("memorials").update({ status: "hidden" }).eq("id", hidden.id)).error).toBeNull();
    expect(await image(id)).toMatchObject({ status: 404, bytes: 0 });
  });
});
