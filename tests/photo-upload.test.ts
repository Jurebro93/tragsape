import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { adminClient, anonClient, cleanupUsers, createAnonymousUser, createDraft, createUser, type TestUser } from "./helpers/supabase";

/**
 * Učitavanje fotografije: pravo uređivanja i granica paketa provjeravaju se PRIJE obrade slike, a
 * veličina i učestalost prije čitanja obrasca, da anonimna sesija ne može opteretiti poslužitelj.
 */

const mocks = vi.hoisted(() => ({
  getViewer: vi.fn(),
  withinRateLimit: vi.fn(),
  processPhoto: vi.fn(),
  check: vi.fn(),
  /** Klijent s korisnikovom sesijom; prazan znači da test ne ide dalje od provjere prava. */
  client: { current: null as unknown },
}));

vi.mock("next/cache", () => ({ revalidateTag: vi.fn() }));
vi.mock("@/server/auth", () => ({ getViewer: mocks.getViewer }));
vi.mock("@/server/public/visitor", () => ({ withinRateLimit: mocks.withinRateLimit, dailyIpHash: () => "sazetak" }));
vi.mock("@/server/supabase/session", () => ({
  createSessionClient: async () => mocks.client.current ?? ({ rpc: (name: string, args: unknown) => mocks.check(name, args) }),
}));
vi.mock("@/server/memorials/photos", () => ({
  MAX_UPLOAD_BYTES: 12 * 1024 * 1024,
  MEDIA_BUCKET: "memorial-media",
  processPhoto: mocks.processPhoto,
  removePhotoFiles: vi.fn(),
  variantPath: (path: string, variant: string) => `${path}/${variant}.webp`,
}));

import { revalidateTag } from "next/cache";
import { POST } from "@/app/api/fotografije/route";

const MEMORIAL_ID = "11111111-2222-4333-8444-555555555555";

function upload(bytes = 1024, memorialId = MEMORIAL_ID): Request {
  const form = new FormData();
  form.set("memorialId", memorialId);
  form.set("file", new File([new Uint8Array(bytes)], "slika.jpg", { type: "image/jpeg" }));
  return new Request("http://localhost/api/fotografije", { method: "POST", body: form });
}

async function result(request: Request) {
  const response = await POST(request);
  return { status: response.status, error: ((await response.json()) as { error?: string }).error };
}

describe("ruta za fotografije: redoslijed provjera", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getViewer.mockResolvedValue({ id: "korisnik", email: null, isAnonymous: true });
    mocks.withinRateLimit.mockResolvedValue(true);
    mocks.check.mockResolvedValue({ data: "ok", error: null });
    mocks.processPhoto.mockRejectedValue(new Error("nije slika"));
  });

  it("bez sesije ne troši ni ograničenje ni obradu", async () => {
    mocks.getViewer.mockResolvedValue(null);
    expect(await result(upload())).toEqual({ status: 401, error: "auth" });
    expect(mocks.withinRateLimit).not.toHaveBeenCalled();
    expect(mocks.processPhoto).not.toHaveBeenCalled();
  });

  it("preveliko tijelo odbija po zaglavlju, prije čitanja obrasca", async () => {
    const request = new Request("http://localhost/api/fotografije", {
      method: "POST",
      headers: { "content-length": String(13 * 1024 * 1024), "content-type": "multipart/form-data; boundary=x" },
      body: "x",
    });
    expect(await result(request)).toEqual({ status: 413, error: "size" });
    expect(mocks.check).not.toHaveBeenCalled();
    expect(mocks.processPhoto).not.toHaveBeenCalled();
  });

  it("preveliko tijelo bez zaglavlja o duljini prekida se pri čitanju", async () => {
    const chunk = new Uint8Array(1024 * 1024);
    let sent = 0;
    const body = new ReadableStream<Uint8Array>({
      pull(controller) {
        sent += 1;
        if (sent > 40) {
          controller.close();
        } else {
          controller.enqueue(chunk);
        }
      },
    });
    const request = new Request("http://localhost/api/fotografije", {
      method: "POST",
      headers: { "content-type": "multipart/form-data; boundary=x" },
      body,
      duplex: "half",
    } as RequestInit);
    expect(await result(request)).toEqual({ status: 413, error: "size" });
    // Čitanje je stalo odmah iznad granice (12 MB + prostor za obrazac), a ne nakon svih 40 MB.
    expect(sent).toBeLessThan(16);
    expect(mocks.processPhoto).not.toHaveBeenCalled();
  });

  it("prevelika datoteka unutar obrasca se ne obrađuje", async () => {
    // Tijelo stane u granicu tijela, ali sama datoteka prelazi 12 MB.
    expect(await result(upload(12 * 1024 * 1024 + 1))).toEqual({ status: 413, error: "size" });
    expect(mocks.processPhoto).not.toHaveBeenCalled();
  });

  it("previše učitavanja staje prije čitanja obrasca i obrade", async () => {
    mocks.withinRateLimit.mockResolvedValue(false);
    expect(await result(upload())).toEqual({ status: 429, error: "rate" });
    expect(mocks.check).not.toHaveBeenCalled();
    expect(mocks.processPhoto).not.toHaveBeenCalled();
  });

  it("ograničenje se vodi po korisniku i po sažetku adrese", async () => {
    await result(upload());
    expect(mocks.withinRateLimit.mock.calls.map((call) => call[0])).toEqual(["fotografije:korisnik", "fotografije-ip:sazetak"]);
  });

  it("tuđi spomen se odbija prije obrade", async () => {
    mocks.check.mockResolvedValue({ data: "forbidden", error: null });
    expect(await result(upload())).toEqual({ status: 403, error: "forbidden" });
    expect(mocks.check).toHaveBeenCalledWith("photo_upload_check", { p_memorial_id: MEMORIAL_ID });
    expect(mocks.processPhoto).not.toHaveBeenCalled();
  });

  it("pun paket se odbija prije obrade", async () => {
    mocks.check.mockResolvedValue({ data: "limit", error: null });
    expect(await result(upload())).toEqual({ status: 409, error: "limit" });
    expect(mocks.processPhoto).not.toHaveBeenCalled();
  });

  it("greška provjere zatvara, ne propušta", async () => {
    mocks.check.mockResolvedValue({ data: null, error: { message: "baza" } });
    expect(await result(upload())).toEqual({ status: 403, error: "forbidden" });
    expect(mocks.processPhoto).not.toHaveBeenCalled();
  });

  it("neispravan identifikator spomena ne dolazi do baze", async () => {
    expect(await result(upload(1024, "nije-uuid"))).toEqual({ status: 400, error: "generic" });
    expect(mocks.check).not.toHaveBeenCalled();
  });

  it("obrada počinje tek kad sve provjere prođu", async () => {
    expect(await result(upload())).toEqual({ status: 415, error: "type" });
    expect(mocks.processPhoto).toHaveBeenCalledTimes(1);
  });
});

describe("objavljen spomen nakon učitavanja", () => {
  afterAll(async () => {
    mocks.client.current = null;
    await cleanupUsers();
  });

  it("vlasnik odmah vidi novu stranicu, a prva fotografija osvježava i Livadu i sitemap", async () => {
    const user = await createUser("foto-objavljen");
    const id = await createDraft(user.client, "Objavljen");
    const { data: slug } = await user.client.rpc("publish_memorial", { p_id: id });
    vi.clearAllMocks();
    mocks.client.current = user.client;
    mocks.getViewer.mockResolvedValue({ id: user.id, email: user.email, isAnonymous: false });
    mocks.withinRateLimit.mockResolvedValue(true);
    mocks.processPhoto.mockResolvedValue({ width: 1, height: 1, files: [] });
    const now = { expire: 0 };
    const page = [[`memorial:${id}`, now], [`memorial-slug:${slug}`, now]];

    expect((await result(upload(1024, id))).status).toBe(200);
    expect(vi.mocked(revalidateTag).mock.calls).toEqual([...page, ["livada", now], ["sitemap", now]]);

    vi.mocked(revalidateTag).mockClear();
    expect((await result(upload(1024, id))).status).toBe(200);
    expect(vi.mocked(revalidateTag).mock.calls).toEqual(page);
  });
});

describe("dvije istodobne prve fotografije", () => {
  afterAll(async () => {
    mocks.client.current = null;
    await cleanupUsers();
  });

  it("naslovna postaje samo jedna, i to ona koju obrazac dobije kao naslovnu", async () => {
    const user = await createUser("foto-istodobno");
    const id = await createDraft(user.client, "Istodobno");
    vi.clearAllMocks();
    // Oba zahtjeva prvo pročitaju da naslovne nema, a tek onda je postavljaju.
    let reads = 0;
    let release = () => {};
    const bothRead = new Promise<void>((resolve) => (release = resolve));
    mocks.client.current = new Proxy(user.client, {
      get(target, key) {
        if (key !== "from") {
          const value = Reflect.get(target, key) as unknown;
          return typeof value === "function" ? value.bind(target) : value;
        }
        return (table: string) => {
          const query = target.from(table as "memorials");
          if (table !== "memorials") {
            return query;
          }
          return {
            update: query.update.bind(query),
            select: (columns: string) => ({
              eq: (_column: string, value: string) => ({
                maybeSingle: async () => {
                  const result = await query.select(columns as "id").eq("id", value).maybeSingle();
                  reads += 1;
                  if (reads === 2) {
                    release();
                  }
                  await bothRead;
                  return result;
                },
              }),
            }),
          };
        };
      },
    });
    mocks.getViewer.mockResolvedValue({ id: user.id, email: user.email, isAnonymous: false });
    mocks.withinRateLimit.mockResolvedValue(true);
    mocks.processPhoto.mockResolvedValue({ width: 1, height: 1, files: [] });

    const answers = await Promise.all(
      [1, 2].map(async () => (await (await POST(upload(1024, id))).json()) as { photo: { id: string }; isCover: boolean }),
    );
    const covers = answers.filter((answer) => answer.isCover);
    expect(covers).toHaveLength(1);
    const { data } = await adminClient().from("memorials").select("cover_photo_id").eq("id", id).single();
    expect(data!.cover_photo_id).toBe(covers[0].photo.id);
  });
});

describe("photo_upload_check u bazi", () => {
  const service = adminClient();
  let owner: TestUser;
  let stranger: TestUser;

  beforeAll(async () => {
    [owner, stranger] = await Promise.all([createUser("foto-vlasnik"), createUser("foto-stranac")]);
  });

  afterAll(async () => {
    await cleanupUsers();
  });

  it("vlasnik smije, stranac i anonimna sesija ne, a nepostojeći spomen je isto što i tuđi", async () => {
    const id = await createDraft(owner.client, "Foto");
    const anonymous = await createAnonymousUser();
    expect((await owner.client.rpc("photo_upload_check", { p_memorial_id: id })).data).toBe("ok");
    expect((await stranger.client.rpc("photo_upload_check", { p_memorial_id: id })).data).toBe("forbidden");
    expect((await anonymous.client.rpc("photo_upload_check", { p_memorial_id: id })).data).toBe("forbidden");
    expect((await owner.client.rpc("photo_upload_check", { p_memorial_id: crypto.randomUUID() })).data).toBe("forbidden");
    // Posjetitelj bez sesije funkciju ne smije ni pozvati.
    expect((await anonClient().rpc("photo_upload_check", { p_memorial_id: id })).error).not.toBeNull();
  });

  it("anonimni vlasnik nacrta smije učitati u svoj nacrt", async () => {
    const anonymous = await createAnonymousUser();
    const id = await createDraft(anonymous.client, "Anonimni");
    expect((await anonymous.client.rpc("photo_upload_check", { p_memorial_id: id })).data).toBe("ok");
  });

  it("besplatni spomen staje na dvije fotografije, isto kao okidač pri upisu", async () => {
    const id = await createDraft(owner.client, "Granica");
    for (const name of ["a", "b"]) {
      expect((await owner.client.rpc("photo_upload_check", { p_memorial_id: id })).data).toBe("ok");
      const insert = await owner.client.from("memorial_photos").insert({ memorial_id: id, storage_path: `${id}/${name}`, created_by: owner.id });
      expect(insert.error).toBeNull();
    }
    expect((await owner.client.rpc("photo_upload_check", { p_memorial_id: id })).data).toBe("limit");
    const third = await owner.client.from("memorial_photos").insert({ memorial_id: id, storage_path: `${id}/c`, created_by: owner.id });
    expect(third.error?.message).toContain("photo_limit");
    // Plaćeni paket: granica je 50, pa se s dvije fotografije smije dalje.
    expect((await service.from("memorials").update({ tier: "memorial" }).eq("id", id)).error).toBeNull();
    expect((await owner.client.rpc("photo_upload_check", { p_memorial_id: id })).data).toBe("ok");
  });
});
