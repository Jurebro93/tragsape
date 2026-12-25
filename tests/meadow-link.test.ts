import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { adminClient, anonClient, cleanupUsers, createDraft, createUser, type TestUser } from "./helpers/supabase";

process.env.HASH_SECRET ??= "testna-tajna-za-sazetke";

// Predmemorija Nexta ne postoji izvan aplikacije; funkcije se u testu zovu izravno.
vi.mock("next/cache", () => ({ cacheLife: vi.fn(), cacheTag: vi.fn(), revalidateTag: vi.fn(), updateTag: vi.fn() }));

/**
 * Livada sjećanja, drugi dio: jedan cvijet umjesto dva (veza traga i javnog spomena), kartica cvijeta sa
 * spomenom, dan kojeg se sjećaš i filtar pasmina. Težište je privatnost: spomen koji nije javan nikad ne
 * ostavlja vezu ni svoju adresu na cvijetu.
 */

const admin = adminClient();
const anon = anonClient();
let owner: TestUser;
let other: TestUser;
const flowerIds: string[] = [];

/** Ime koje se ne sudara s drugim testovima; samo slova, kao što traži livada. */
function petName(prefix: string): string {
  const letters = [...crypto.randomUUID().replace(/[^a-f]/g, "")].slice(0, 8).join("");
  return `${prefix} ${letters}`.slice(0, 30);
}

async function leaveFlower(name: string, email: string, options: { confirmEmail?: boolean; anniversary?: boolean } = {}) {
  const { data, error } = await admin
    .from("meadow_flowers")
    .insert({
      name,
      species: "macka",
      petal: "sljiva",
      status: "pending",
      number: null,
      email,
      consent_text: "test",
      dedication: "Hvala za sve.",
      dedication_status: "approved",
      anniversary_opt_in: options.anniversary ?? false,
    })
    .select("id, claim_token, day_key")
    .single();
  if (error || !data) throw new Error(`Trag nije upisan: ${error?.message}`);
  flowerIds.push(data.id);
  const placed = await admin.rpc("confirm_meadow_flower", { p_token: data.claim_token });
  const number = placed.data?.[0]?.number;
  if (placed.error || typeof number !== "number") throw new Error(`Trag nije dobio mjesto: ${placed.error?.message}`);
  if (options.confirmEmail ?? true) {
    const confirmed = await admin.rpc("confirm_meadow_email", { p_token: data.claim_token });
    if (confirmed.error) throw new Error(`Adresa nije potvrđena: ${confirmed.error.message}`);
  }
  return { ...data, number };
}

const flowerRow = async (id: string) =>
  (await admin.from("meadow_flowers").select("id, number, name, species, petal, status, memorial_id, memorial_slug, dedication, zone_index").eq("id", id).single()).data;

const memorialFlowers = async (memorialId: string) =>
  (await admin.from("meadow_flowers").select("id, email, status, petal").eq("memorial_id", memorialId)).data ?? [];

const slugOf = async (memorialId: string) => (await admin.from("memorials").select("slug").eq("id", memorialId).single()).data?.slug ?? "";

/** Što javnost vidi o cvijetu: redak s livade, stranica cvijeta i kartica spomena. */
async function publicView(number: number) {
  const row = await anon.from("meadow_flowers").select("number, name, memorial_slug, status").eq("number", number).maybeSingle();
  const trail = await anon.rpc("public_meadow_trail", { p_number: number });
  const card = await anon.rpc("meadow_flower_card", { p_number: number });
  expect(row.error).toBeNull();
  expect(trail.error).toBeNull();
  expect(card.error).toBeNull();
  return { row: row.data, trail: trail.data?.[0] ?? null, card: card.data ?? [] };
}

async function publish(user: TestUser, name: string): Promise<string> {
  const id = await createDraft(user.client, name);
  // Paket postavlja servisna uloga (kao webhook), da test ne udari u granicu besplatnih spomena po računu.
  const paid = await admin.from("memorials").update({ tier: "memorial" }).eq("id", id);
  if (paid.error) throw new Error(paid.error.message);
  const published = await user.client.rpc("publish_memorial", { p_id: id });
  if (published.error) throw new Error(`Spomen nije objavljen: ${published.error.message}`);
  return id;
}

async function setVisibility(user: TestUser, id: string, visibility: "public" | "unlisted" | "private") {
  const paid = await admin.from("memorials").update({ tier: "memorial" }).eq("id", id);
  if (paid.error) throw new Error(paid.error.message);
  const changed = await user.client.rpc("set_memorial_visibility", { p_id: id, p_visibility: visibility });
  if (changed.error) throw new Error(`Vidljivost nije postavljena: ${changed.error.message}`);
}

beforeAll(async () => {
  owner = await createUser("livada-veza");
  other = await createUser("livada-drugi");
});

afterAll(async () => {
  if (flowerIds.length > 0) await admin.from("meadow_flowers").delete().in("id", flowerIds);
  await cleanupUsers();
});

describe("Livada sjećanja: jedan cvijet umjesto dva", () => {
  it("javni spomen vlasnika traga veže se na njegov cvijet i ne stvara drugi", async () => {
    const name = petName("Žućo");
    const flower = await leaveFlower(name, owner.email.toUpperCase());
    const before = await flowerRow(flower.id);

    // Ime u spomenu drukčijim slovima, uključujući č, ć, ž, š, đ.
    const memorialId = await publish(owner, name.toUpperCase());
    const slug = await slugOf(memorialId);
    const after = await flowerRow(flower.id);
    expect(after?.memorial_id).toBe(memorialId);
    expect(after?.memorial_slug).toBe(slug);
    // Cvijet ostaje kakav je bio: broj, mjesto, boja, vrsta, ime i posveta.
    expect(after).toMatchObject({
      number: before?.number,
      zone_index: before?.zone_index,
      petal: "sljiva",
      species: "macka",
      name,
      dedication: "Hvala za sve.",
      status: "visible",
    });
    // Spomen nema drugi cvijet.
    expect(await memorialFlowers(memorialId)).toHaveLength(1);

    const seen = await publicView(flower.number);
    expect(seen.row?.memorial_slug).toBe(slug);
    expect(seen.trail?.memorial_slug).toBe(slug);
    expect(seen.card).toHaveLength(1);
    expect(seen.card[0]).toMatchObject({ slug, candle_count: 0 });
    expect(Object.keys(seen.card[0]).sort()).toEqual(
      ["birth_date", "birth_precision", "candle_count", "cover_photo_id", "death_date", "death_precision", "slug"].sort(),
    );
  });

  it("privatni i „samo s poveznicom” spomen nikad ne ostave vezu ni adresu spomena na cvijetu", async () => {
    const name = petName("Tiha");
    const flower = await leaveFlower(name, owner.email);
    const memorialId = await publish(owner, name);
    const slug = await slugOf(memorialId);
    expect((await flowerRow(flower.id))?.memorial_id).toBe(memorialId);

    const expectUnlinked = async () => {
      const row = await flowerRow(flower.id);
      // Cvijet se odveže i ostaje na livadi, ne skriva se.
      expect(row).toMatchObject({ memorial_id: null, memorial_slug: null, status: "visible", name, petal: "sljiva" });
      const seen = await publicView(flower.number);
      expect(seen.row?.memorial_slug).toBeNull();
      expect(seen.trail?.memorial_slug).toBeNull();
      expect(seen.card).toEqual([]);
      // Nijedan javni redak livade ne nosi adresu tog spomena, a spomen nema ni vlastiti vidljiv cvijet.
      expect((await anon.from("meadow_flowers").select("number").eq("memorial_slug", slug)).data ?? []).toEqual([]);
      expect((await memorialFlowers(memorialId)).filter((item) => item.status === "visible")).toEqual([]);
    };

    for (const visibility of ["unlisted", "private"] as const) {
      await setVisibility(owner, memorialId, visibility);
      await expectUnlinked();
      // Povratak na javno ponovno veže isti cvijet.
      await setVisibility(owner, memorialId, "public");
      expect((await flowerRow(flower.id))?.memorial_id).toBe(memorialId);
      expect(await memorialFlowers(memorialId)).toHaveLength(1);
    }

    // Popis koji dobiva preglednik: uz javni spomen nosi adresu spomena i oznaku „danas”, inače praznu adresu.
    const { listMeadowRows } = await import("@/server/meadow");
    const linked = (await listMeadowRows()).find((row) => row[0] === flower.number);
    expect(linked).toHaveLength(8);
    expect(linked?.[4]).toBe(slug);
    expect(linked?.[7]).toBe(1);
    await setVisibility(owner, memorialId, "private");
    const rows = await listMeadowRows();
    expect(rows.find((row) => row[0] === flower.number)?.[4]).toBe("");
    expect(rows.some((row) => row[4] === slug)).toBe(false);
    await setVisibility(owner, memorialId, "public");

    // Povlačenje objave također odveže cvijet.
    expect((await owner.client.rpc("unpublish_memorial", { p_id: memorialId })).error).toBeNull();
    await expectUnlinked();
  });

  it("spomen objavljen izravno kao privatan ili „samo s poveznicom” ne dotakne cvijet", async () => {
    for (const visibility of ["private", "unlisted"] as const) {
      const name = petName("Skriven");
      const flower = await leaveFlower(name, owner.email);
      const id = await createDraft(owner.client, name);
      // Paket i vidljivost postavlja servisna uloga, kao webhook nakon plaćanja; objava slijedi.
      expect((await admin.from("memorials").update({ tier: "memorial", visibility }).eq("id", id)).error).toBeNull();
      expect((await owner.client.rpc("publish_memorial", { p_id: id })).error).toBeNull();
      const state = await admin.from("memorials").select("status, visibility").eq("id", id).single();
      expect(state.data).toEqual({ status: "published", visibility });

      expect(await flowerRow(flower.id)).toMatchObject({ memorial_id: null, memorial_slug: null, status: "visible" });
      expect(await memorialFlowers(id)).toEqual([]);
      const seen = await publicView(flower.number);
      expect(seen.row?.memorial_slug).toBeNull();
      expect(seen.card).toEqual([]);
    }
  });

  it("ne veže kad nije jednoznačno: dva ista traga, nepotvrđena adresa, tuđa adresa ili drugo ime", async () => {
    // Dva potvrđena traga istog imena s iste adrese.
    const twin = petName("Dvojac");
    const first = await leaveFlower(twin, owner.email);
    const second = await leaveFlower(twin, owner.email);
    const twinMemorial = await publish(owner, twin);
    expect((await flowerRow(first.id))?.memorial_id).toBeNull();
    expect((await flowerRow(second.id))?.memorial_id).toBeNull();
    const own = await memorialFlowers(twinMemorial);
    expect(own).toHaveLength(1);
    expect(own[0]).toMatchObject({ email: null, petal: "terakota" });

    // Adresa traga nije potvrđena.
    const unconfirmedName = petName("Nepotvrđen");
    const unconfirmed = await leaveFlower(unconfirmedName, owner.email, { confirmEmail: false });
    const unconfirmedMemorial = await publish(owner, unconfirmedName);
    expect((await flowerRow(unconfirmed.id))?.memorial_id).toBeNull();
    expect((await memorialFlowers(unconfirmedMemorial))[0]?.email).toBeNull();

    // Trag s tuđe adrese, isto ime.
    const foreignName = petName("Tuđi");
    const foreign = await leaveFlower(foreignName, other.email);
    const foreignMemorial = await publish(owner, foreignName);
    expect((await flowerRow(foreign.id))?.memorial_id).toBeNull();
    expect((await memorialFlowers(foreignMemorial))[0]?.email).toBeNull();

    // Ista adresa, drugo ime.
    const named = await leaveFlower(petName("Jedno"), owner.email);
    await publish(owner, petName("Drugo"));
    expect((await flowerRow(named.id))?.memorial_id).toBeNull();

    // Skriven trag (moderacija) se ne veže.
    const hiddenName = petName("Sakriven");
    const hidden = await leaveFlower(hiddenName, owner.email);
    await admin.from("meadow_flowers").update({ status: "hidden" }).eq("id", hidden.id);
    await publish(owner, hiddenName);
    expect(await flowerRow(hidden.id)).toMatchObject({ memorial_id: null, status: "hidden" });
  });

  it("postojeći dvojnici se ne spajaju: trag potvrđen nakon objave ostaje zaseban cvijet", async () => {
    const name = petName("Kasni");
    const memorialId = await publish(owner, name);
    const flower = await leaveFlower(name, owner.email);
    // Ponovna sinkronizacija spomena (npr. izmjena vrste) ne dira posjetiteljev cvijet.
    expect((await admin.from("memorials").update({ species: "macka" }).eq("id", memorialId)).error).toBeNull();
    expect((await flowerRow(flower.id))?.memorial_id).toBeNull();
    const own = await memorialFlowers(memorialId);
    expect(own).toHaveLength(1);
    expect(own[0].email).toBeNull();
  });

  it("promjena imena spomena odveže cvijet, a brisanje spomena ga ostavlja na livadi", async () => {
    const name = petName("Stalan");
    const flower = await leaveFlower(name, owner.email);
    const memorialId = await publish(owner, name);
    expect((await flowerRow(flower.id))?.memorial_id).toBe(memorialId);

    // Drugo ime: veza više ne vrijedi, a spomen dobiva vlastiti cvijet. Ime traga se ne mijenja.
    const renamed = petName("Novo");
    expect((await admin.from("memorials").update({ name: renamed }).eq("id", memorialId)).error).toBeNull();
    expect(await flowerRow(flower.id)).toMatchObject({ memorial_id: null, memorial_slug: null, name, status: "visible" });
    const own = await memorialFlowers(memorialId);
    expect(own).toHaveLength(1);
    expect(own[0].email).toBeNull();

    // Vezan cvijet preživi brisanje spomena.
    const kept = petName("Ostaje");
    const keptFlower = await leaveFlower(kept, owner.email);
    const keptMemorial = await publish(owner, kept);
    expect((await flowerRow(keptFlower.id))?.memorial_id).toBe(keptMemorial);
    expect((await admin.from("memorials").delete().eq("id", keptMemorial)).error).toBeNull();
    expect(await flowerRow(keptFlower.id)).toMatchObject({ memorial_id: null, memorial_slug: null, status: "visible", name: kept });
  });
});

describe("Livada sjećanja: moderacija vezanog traga", () => {
  it("admin prepoznaje posjetiteljev cvijet i kad je vezan uz spomen, i može ga sakriti", async () => {
    const moderator = await createUser("livada-admin");
    expect((await admin.from("profiles").update({ role: "admin" }).eq("id", moderator.id)).error).toBeNull();

    // Vezan posjetiteljev cvijet i cvijet koji je stvorio sam spomen: oba imaju adresu spomena.
    const name = petName("Vezan");
    const flower = await leaveFlower(name, owner.email);
    const memorialId = await publish(owner, name);
    expect((await flowerRow(flower.id))?.memorial_id).toBe(memorialId);
    const plainMemorial = await publish(other, petName("Samo spomen"));
    const plain = (await admin.from("meadow_flowers").select("id, memorial_slug").eq("memorial_id", plainMemorial).single()).data;
    expect(plain?.memorial_slug).toBeTruthy();

    const ids = [flower.id, plain?.id ?? ""];
    const seen = await moderator.client.rpc("admin_meadow_visitor_flowers", { p_ids: ids });
    expect(seen.error).toBeNull();
    expect(seen.data).toEqual([flower.id]);

    // Tko nije admin ne doznaje čiji je cvijet.
    expect((await owner.client.rpc("admin_meadow_visitor_flowers", { p_ids: ids })).error?.code).toBe("42501");
    expect((await anon.rpc("admin_meadow_visitor_flowers", { p_ids: ids })).error).not.toBeNull();

    // Sakrivanje kao u adminu: sesija admina, samo stanje.
    const hidden = await moderator.client.from("meadow_flowers").update({ status: "hidden" }).eq("id", flower.id).select("id");
    expect(hidden.error).toBeNull();
    expect(hidden.data).toHaveLength(1);
    const gone = await publicView(flower.number);
    expect(gone.row).toBeNull();
    expect(gone.trail).toBeNull();
    expect(gone.card).toEqual([]);

    // Izmjena spomena ne vraća skriveni trag i ne stvara drugi cvijet.
    expect((await admin.from("memorials").update({ species: "pas" }).eq("id", memorialId)).error).toBeNull();
    expect(await flowerRow(flower.id)).toMatchObject({ status: "hidden", memorial_id: memorialId });
    expect(await memorialFlowers(memorialId)).toHaveLength(1);

    // Admin ga može i vratiti.
    expect((await moderator.client.from("meadow_flowers").update({ status: "visible" }).eq("id", flower.id)).error).toBeNull();
    expect((await publicView(flower.number)).row?.memorial_slug).toBe(await slugOf(memorialId));
  });
});

describe("Livada sjećanja: kartica cvijeta sa spomenom", () => {
  it("vraća podatke samo za objavljen javni spomen, i preko rute", async () => {
    const name = petName("Kartica");
    const memorialId = await publish(owner, name);
    const flower = (await admin.from("meadow_flowers").select("id, number").eq("memorial_id", memorialId).single()).data;
    const number = flower?.number ?? 0;
    expect(number).toBeGreaterThan(0);
    await admin.from("memorials").update({ birth_date: "2012-05-01", death_date: "2025-03-02" }).eq("id", memorialId);

    const { GET } = await import("@/app/api/livada/kartica/[broj]/route");
    const ask = (value: string) => GET(new Request(`http://localhost/api/livada/kartica/${value}`), { params: Promise.resolve({ broj: value }) });

    const open = await anon.rpc("meadow_flower_card", { p_number: number });
    expect(open.data?.[0]).toMatchObject({ slug: await slugOf(memorialId), birth_date: "2012-05-01", death_date: "2025-03-02" });
    const response = await ask(String(number));
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ birthDate: "2012-05-01", deathDate: "2025-03-02", candleCount: 0 });
    for (const bad of ["0", "abc", "-1", "999999999999"]) {
      expect((await ask(bad)).status).toBe(404);
    }

    for (const visibility of ["unlisted", "private"] as const) {
      await setVisibility(owner, memorialId, visibility);
      expect((await anon.rpc("meadow_flower_card", { p_number: number })).data ?? []).toEqual([]);
      expect((await admin.rpc("meadow_flower_card", { p_number: number })).data ?? []).toEqual([]);
    }
  });
});

describe("Livada sjećanja: dan kojeg se sjećaš", () => {
  it("upisuje se samo ispravnim ključem, uz uključen podsjetnik i ispravan datum", async () => {
    const flower = await leaveFlower(petName("Pamtim"), `${crypto.randomUUID().slice(0, 8)}@test.tragsape.local`, { anniversary: true });
    const save = (key: string, month: number, day: number, number = flower.number) =>
      admin.rpc("set_meadow_remember_day", { p_number: number, p_key: key, p_month: month, p_day: day, p_consent: "Privola za dan." });
    const stored = async (id = flower.id) =>
      (await admin.from("meadow_flowers").select("remember_month, remember_day, consent_text, email_confirmed_at, anniversary_opt_in").eq("id", id).single()).data;

    expect(flower.day_key).toMatch(/^[0-9a-f]{32}$/);
    expect(flower.day_key).not.toBe(flower.claim_token);
    // Pogrešan ključ, ključ za potvrdu adrese, tuđi broj i nepostojeći datumi ne prolaze.
    expect((await save("0".repeat(32), 3, 5)).data).toBe(false);
    expect((await save(flower.claim_token, 3, 5)).data).toBe(false);
    expect((await save(flower.day_key, 3, 5, flower.number + 100000)).data).toBe(false);
    for (const [month, day] of [[2, 30], [4, 31], [13, 1], [0, 5], [5, 0]]) {
      expect((await save(flower.day_key, month, day)).data).toBe(false);
    }
    expect(await stored()).toMatchObject({ remember_month: null, remember_day: null });

    expect((await save(flower.day_key, 2, 29)).data).toBe(true);
    expect((await save(flower.day_key, 3, 5)).data).toBe(true);
    const row = await stored();
    expect(row).toMatchObject({ remember_month: 3, remember_day: 5 });
    // Privola se dopiše jednom, a ključ ne mijenja ništa drugo.
    expect(row?.consent_text).toBe("test Privola za dan.");

    // Javnost ne može zvati upis niti čitati ključ i dan.
    for (const client of [anon, owner.client]) {
      expect((await client.rpc("set_meadow_remember_day", { p_number: flower.number, p_key: flower.day_key, p_month: 1, p_day: 1, p_consent: "" })).error).not.toBeNull();
      for (const column of ["day_key", "remember_month", "remember_day"]) {
        expect((await client.from("meadow_flowers").select(column as "id").eq("id", flower.id)).error).not.toBeNull();
      }
    }

    // Bez uključenog podsjetnika ili nakon prvog dana ključ više ne vrijedi.
    const quiet = await leaveFlower(petName("Bez"), `${crypto.randomUUID().slice(0, 8)}@test.tragsape.local`);
    expect((await save(quiet.day_key, 3, 5, quiet.number)).data).toBe(false);
    const late = await leaveFlower(petName("Kasno"), `${crypto.randomUUID().slice(0, 8)}@test.tragsape.local`, { anniversary: true });
    await admin.from("meadow_flowers").update({ created_at: new Date(Date.now() - 2 * 86_400_000).toISOString() }).eq("id", late.id);
    expect((await save(late.day_key, 3, 5, late.number)).data).toBe(false);
    expect(await stored(late.id)).toMatchObject({ remember_month: null, remember_day: null });
  });

  it("ruta /api/livada/dan sprema dan i odbija sve ostalo", async () => {
    const flower = await leaveFlower(petName("Ruta"), `${crypto.randomUUID().slice(0, 8)}@test.tragsape.local`, { anniversary: true });
    const { POST } = await import("@/app/api/livada/dan/route");
    const ask = (body: unknown) =>
      POST(
        new Request("http://localhost/api/livada/dan", {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-forwarded-for": `10.8.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}` },
          body: typeof body === "string" ? body : JSON.stringify(body),
        }),
      );
    expect((await ask("nije json")).status).toBe(400);
    expect((await ask({ number: flower.number, key: flower.day_key, month: 2, day: 31 })).status).toBe(400);
    expect((await ask({ number: flower.number, key: flower.day_key, month: "3", day: 5 })).status).toBe(400);
    expect((await ask({ number: flower.number, key: flower.claim_token, month: 3, day: 5 })).status).toBe(404);
    expect((await ask({ number: flower.number, key: "nije-kljuc", month: 3, day: 5 })).status).toBe(404);
    const ok = await ask({ number: flower.number, key: flower.day_key, month: 11, day: 30 });
    expect(ok.status).toBe(200);
    const row = await admin.from("meadow_flowers").select("remember_month, remember_day").eq("id", flower.id).single();
    expect(row.data).toEqual({ remember_month: 11, remember_day: 30 });
  });
});

describe("Livada: filtar pasmina po skupini zapisa", () => {
  it("vraća samo objavljene javne spomene čija je pasmina jedan od zapisa skupine", async () => {
    const tag = [...crypto.randomUUID().replace(/[^a-f]/g, "")].slice(0, 8).join("");
    const make = async (name: string, breed: string) => {
      const id = await publish(owner, petName(name));
      expect((await admin.from("memorials").update({ breed }).eq("id", id)).error).toBeNull();
      return id;
    };
    const a = await make("Prvi", `Mješanac ${tag}`);
    const b = await make("Drugi", `  mjesanac ${tag} `);
    const c = await make("Treći", `Labrador ${tag}`);
    const hiddenId = await make("Četvrti", `mješanac ${tag}`);
    await setVisibility(owner, hiddenId, "unlisted");
    const privateId = await make("Peti", `mješanac ${tag}`);
    await setVisibility(owner, privateId, "private");
    const draft = await createDraft(owner.client, petName("Nacrt"));
    await admin.from("memorials").update({ breed: `mješanac ${tag}` }).eq("id", draft);

    const found = await anon.rpc("livada_by_breeds", { p_breeds: [`mješanac ${tag}`, `mjesanac ${tag}`] });
    expect(found.error).toBeNull();
    expect((found.data ?? []).map((row) => row.id).sort()).toEqual([a, b].sort());
    expect(found.data?.some((row) => row.id === c)).toBe(false);
    // Uz vrstu koja ne odgovara nema rezultata; granica se poštuje.
    expect((await anon.rpc("livada_by_breeds", { p_breeds: [`mješanac ${tag}`], p_species: "macka" })).data ?? []).toEqual([]);
    expect((await anon.rpc("livada_by_breeds", { p_breeds: [`mješanac ${tag}`, `mjesanac ${tag}`], p_limit: 1 })).data).toHaveLength(1);
  });
});
