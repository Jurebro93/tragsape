import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { Viewer } from "@/server/auth";
import type { Client } from "./helpers/supabase";

// Sesija u testu: tko gleda stranicu i kojim klijentom čita bazu.
const session: { viewer: Viewer | null; client: Client | null } = { viewer: null, client: null };

// refresh() radi samo unutar poslužiteljske akcije u Nextu; ovdje se samo bilježi je li pozvan.
const refresh = vi.hoisted(() => vi.fn());
vi.mock("next/cache", async (importOriginal) => ({ ...(await importOriginal<typeof import("next/cache")>()), refresh }));
vi.mock("@/server/auth", () => ({ getViewer: async () => session.viewer }));
vi.mock("@/server/supabase/session", () => ({ createSessionClient: async () => session.client }));
// Cjenik se u aplikaciji čita kroz predmemoriju Nexta; ovdje je dovoljan jedan proizvod.
vi.mock("@/server/catalog", () => ({
  getProducts: async () => ({ memorial: { key: "memorial", name: "Memorijal", unitAmountCents: 1900, baseAmountCents: 2900 } }),
}));
vi.mock("@/server/public/visitor", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/server/public/visitor")>()),
  actionIpHash: async () => `test-${crypto.randomUUID()}`,
}));

import { hideUpgradeCardAction } from "@/app/spomen/actions";
import { OwnerUpgradeCard } from "@/components/memorial/owner-upgrade-card";
import {
  FREE_PHOTO_LIMIT,
  MEMORIAL_COLUMNS,
  hasSavedBeyondFree,
  presentForTier,
  savedBeyondFree,
  toMemorial,
  type Memorial,
  type MemorialRow,
  type MemorialView,
  type Photo,
} from "@/lib/memorial";
import { RESEND_PER_HOUR, resendConfirmation } from "@/server/owner/confirm-email";
import { reminderDates } from "@/server/owner/reminder-dates";
import { getOwnerUpgradeCard, loadOwnerCardCounts, savedItemsText } from "@/server/owner/upgrade-card";
import { adminClient, anonClient, cleanupUsers, createAnonymousUser, createDraft, createUser, type TestUser } from "./helpers/supabase";

/**
 * Besplatni spomen: što posjetitelj vidi (obje fotografije, bez priče), kartica koju dobiva samo
 * vlasnik i ponovno slanje potvrde adrese. Baza je lokalni Supabase, čitan kao preglednik.
 */

const admin = adminClient();
let owner: TestUser;
let collaborator: TestUser;
let stranger: TestUser;
let memorialId: string;
let memorial: Memorial;

function photo(id: string, sortOrder: number): Photo {
  return { id, caption: null, width: 800, height: 600, sortOrder, kind: "photo" };
}

function viewOf(base: Memorial, photos: Photo[]): MemorialView {
  return {
    memorial: base,
    photos,
    guestbook: [],
    gestures: [],
    timeline: [{ id: "t1", date: "2020-01-01", precision: "day", title: "Dolazak", body: null }],
    letters: [{ id: "l1", writtenOn: "2024-01-01", title: null, body: "Pismo" }],
    shareKey: null,
  };
}

async function loadMemorial(id: string): Promise<Memorial> {
  const { data, error } = await admin.from("memorials").select(MEMORIAL_COLUMNS).eq("id", id).single();
  if (error) {
    throw new Error(error.message);
  }
  return toMemorial(data as MemorialRow);
}

function as(user: { id: string; client: Client } | null, isAnonymous = false): void {
  session.viewer = user ? { id: user.id, email: null, isAnonymous } : null;
  session.client = user ? user.client : anonClient();
}

async function cardHtml(): Promise<string> {
  const element = await OwnerUpgradeCard({ memorial, photoCount: 2 });
  return element ? renderToStaticMarkup(createElement("div", null, element)) : "";
}

beforeAll(async () => {
  owner = await createUser("kartica-vlasnik");
  collaborator = await createUser("kartica-suradnik");
  stranger = await createUser("kartica-stranac");
  memorialId = await createDraft(owner.client, "Medo");
  const saved = await owner.client
    .from("memorials")
    .update({ story_md: "Priča koja se vidi tek uz Memorijal.", traits: ["nježan", "tvrdoglav", "znatiželjan"], nicknames: ["Medeni"] })
    .eq("id", memorialId);
  if (saved.error) {
    throw new Error(saved.error.message);
  }
  const published = await owner.client.rpc("publish_memorial", { p_id: memorialId });
  if (published.error) {
    throw new Error(published.error.message);
  }
  // Suradnik na besplatnom spomenu može ostati nakon povrata novca; upisuje ga servisna uloga.
  const member = await admin.from("memorial_members").insert({
    memorial_id: memorialId,
    user_id: collaborator.id,
    invited_email: collaborator.email,
    accepted_at: new Date().toISOString(),
  });
  if (member.error) {
    throw new Error(member.error.message);
  }
  memorial = await loadMemorial(memorialId);
});

afterAll(async () => {
  await cleanupUsers();
});

describe("što besplatni spomen javno pokazuje", () => {
  it("pokazuje naslovnu i drugu fotografiju, a priču i ostalo tek uz Memorijal", () => {
    const base = { ...memorial, coverPhotoId: "b" };
    const shown = presentForTier(viewOf(base, [photo("a", 0), photo("b", 1), photo("c", 2)]));
    expect(shown.photos.map((item) => item.id)).toEqual(["b", "a"]);
    expect(shown.photos).toHaveLength(FREE_PHOTO_LIMIT);
    expect(shown.memorial.storyMd).toBeNull();
    expect(shown.memorial.traits).toEqual([]);
    expect(shown.memorial.nicknames).toEqual([]);
    expect(shown.timeline).toEqual([]);
    expect(shown.letters).toEqual([]);
    expect(shown.memorial.dedication).toBe(base.dedication);
  });

  it("s jednom fotografijom ili bez nje ne izmišlja drugu", () => {
    expect(presentForTier(viewOf(memorial, [photo("a", 0)])).photos.map((item) => item.id)).toEqual(["a"]);
    expect(presentForTier(viewOf(memorial, [])).photos).toEqual([]);
  });

  it("plaćeni spomen ostaje cijeli", () => {
    const view = viewOf({ ...memorial, tier: "memorial" }, [photo("a", 0), photo("b", 1), photo("c", 2)]);
    expect(presentForTier(view)).toBe(view);
  });
});

describe("što je spremljeno, a ne vidi se", () => {
  it("nabraja činjenice bez sadržaja", () => {
    const saved = savedBeyondFree(memorial, { photos: 2, timeline: 2, letters: 5 });
    expect(saved).toEqual({ story: true, traits: 3, details: 1, video: false, photos: 0, timeline: 2, letters: 5 });
    expect(savedItemsText(saved)).toBe("priča, 3 osobine, 1 pojedinost o karakteru, 2 događaja na vremenskoj crti i 5 pisama");
    expect(savedItemsText(savedBeyondFree({ ...memorial, traits: [], nicknames: [] }, { photos: 4, timeline: 0, letters: 0 }))).toBe(
      "priča i 2 fotografije više",
    );
  });

  it("prazan spomen nema što nabrojiti", () => {
    const empty = savedBeyondFree({ ...memorial, storyMd: "  ", traits: [], nicknames: [] }, { photos: 2, timeline: 0, letters: 0 });
    expect(hasSavedBeyondFree(empty)).toBe(false);
  });
});

describe("kartica za vlasnika", () => {
  it("vlasnik je dobiva, s cijenom i baznom cijenom s poslužitelja", async () => {
    as(owner);
    const card = await getOwnerUpgradeCard(memorial, 2);
    expect(card).toMatchObject({ unitAmountCents: 1900, baseAmountCents: 2900 });
    const html = await cardHtml();
    expect(html).toContain("data-owner-card");
    expect(html).toContain("Spremljeno: priča, 3 osobine i 1 pojedinost o karakteru.");
    expect(html).toContain("19,00");
    expect(html).toContain("Bazna cijena: 29,00");
    expect(html).toContain(`/izradi/${memorialId}/pregled`);
    // Kartica nabraja, ali ne ispisuje sadržaj ni datume.
    expect(html).not.toContain("Priča koja se vidi");
    expect(html).not.toContain("nježan");
  });

  it("suradnik, drugi korisnik i posjetitelj je ne dobivaju ni u HTML-u", async () => {
    for (const user of [collaborator, stranger, null]) {
      as(user);
      expect(await getOwnerUpgradeCard(memorial, 2)).toBeNull();
      expect(await cardHtml()).toBe("");
    }
  });

  it("baza je ne daje nikome osim vlasniku, ni kad aplikacija pogriješi", async () => {
    expect(await loadOwnerCardCounts(owner.client, memorialId)).toEqual({ timeline: 0, letters: 0 });
    expect(await loadOwnerCardCounts(collaborator.client, memorialId)).toBeNull();
    expect(await loadOwnerCardCounts(stranger.client, memorialId)).toBeNull();
    expect(await loadOwnerCardCounts(anonClient(), memorialId)).toBeNull();
    // I kad se aplikaciji podmetne da je suradnik vlasnik, baza ne vraća ništa.
    session.viewer = { id: memorial.ownerId, email: null, isAnonymous: false };
    session.client = collaborator.client;
    expect(await cardHtml()).toBe("");
  });

  it("admin je ne dobiva", async () => {
    const { error } = await admin.from("profiles").update({ role: "admin" }).eq("id", stranger.id);
    expect(error).toBeNull();
    expect((await stranger.client.rpc("is_admin")).data).toBe(true);
    expect(await loadOwnerCardCounts(stranger.client, memorialId)).toBeNull();
    await admin.from("profiles").update({ role: "user" }).eq("id", stranger.id);
  });

  it("nema je na nacrtu ni na plaćenom spomenu", async () => {
    const draftId = await createDraft(owner.client, "Nacrt");
    expect(await loadOwnerCardCounts(owner.client, draftId)).toBeNull();
    const paidId = await createDraft(owner.client, "Plaćeni");
    expect((await owner.client.rpc("publish_memorial", { p_id: paidId })).error).toBeNull();
    expect(await loadOwnerCardCounts(owner.client, paidId)).not.toBeNull();
    expect((await admin.from("memorials").update({ tier: "memorial" }).eq("id", paidId)).error).toBeNull();
    expect(await loadOwnerCardCounts(owner.client, paidId)).toBeNull();
  });

  it("sakriti je može samo vlasnik, trajno i samo kroz funkciju", async () => {
    expect((await collaborator.client.rpc("hide_upgrade_card", { p_memorial_id: memorialId })).data).toBe(false);
    expect((await stranger.client.rpc("hide_upgrade_card", { p_memorial_id: memorialId })).data).toBe(false);
    expect((await anonClient().rpc("hide_upgrade_card", { p_memorial_id: memorialId })).error).not.toBeNull();
    const direct = await owner.client.from("upgrade_card_dismissals").insert({ memorial_id: memorialId });
    expect(direct.error).not.toBeNull();
    expect(await loadOwnerCardCounts(owner.client, memorialId)).not.toBeNull();

    expect((await owner.client.rpc("hide_upgrade_card", { p_memorial_id: memorialId })).data).toBe(true);
    expect((await owner.client.rpc("hide_upgrade_card", { p_memorial_id: memorialId })).data).toBe(true);
    expect(await loadOwnerCardCounts(owner.client, memorialId)).toBeNull();
    as(owner);
    expect(await cardHtml()).toBe("");

    // Zapis vidi samo vlasnik i ne može ga obrisati.
    expect((await owner.client.from("upgrade_card_dismissals").select("memorial_id")).data).toHaveLength(1);
    expect((await collaborator.client.from("upgrade_card_dismissals").select("memorial_id")).data).toEqual([]);
    await owner.client.from("upgrade_card_dismissals").delete().eq("memorial_id", memorialId);
    expect(await loadOwnerCardCounts(owner.client, memorialId)).toBeNull();
  });

  it("gumb „Ne prikazuj više” sakrije karticu i osvježi stranicu", async () => {
    const otherId = await createDraft(owner.client, "Runo");
    expect((await owner.client.rpc("publish_memorial", { p_id: otherId })).error).toBeNull();
    as(owner);
    refresh.mockClear();

    // Neispravan identifikator ne dolazi do baze ni do osvježenja.
    await hideUpgradeCardAction("nije-uuid");
    expect(refresh).not.toHaveBeenCalled();
    expect(await loadOwnerCardCounts(owner.client, otherId)).not.toBeNull();

    await hideUpgradeCardAction(otherId);
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(await loadOwnerCardCounts(owner.client, otherId)).toBeNull();

    // Kad baza odbije poziv (posjetitelj bez prijave), stranica se ne osvježava.
    as(null);
    refresh.mockClear();
    await hideUpgradeCardAction(memorialId);
    expect(refresh).not.toHaveBeenCalled();
  });
});

describe("datumi podsjetnika za zaključanu značajku", () => {
  it("vraća datum samo kad je upisan točan dan", () => {
    expect(
      reminderDates({
        birth_date: "2012-03-14",
        birth_precision: "day",
        adoption_date: null,
        death_date: "2025-06-01",
        death_precision: "month",
      }),
    ).toEqual({ birthday: "2012-03-14", adoption: null, anniversary: null });
    expect(
      reminderDates({
        birth_date: "2012-01-01",
        birth_precision: "year",
        adoption_date: "2012-05-02",
        death_date: "2025-06-09",
        death_precision: "day",
      }),
    ).toEqual({ birthday: null, adoption: "2012-05-02", anniversary: "2025-06-09" });
  });
});

describe("ponovno slanje potvrde adrese", () => {
  beforeAll(() => {
    process.env.HASH_SECRET ??= "testna-tajna-za-sazetke";
  });

  it("šalje na adresu iz računa i staje na ograničenju učestalosti", async () => {
    const anonymous = await createAnonymousUser();
    const email = `potvrda-${crypto.randomUUID().slice(0, 8)}@test.tragsape.local`;
    expect((await anonymous.client.auth.updateUser({ email })).error).toBeNull();
    as(anonymous, true);
    const before = await admin.auth.admin.getUserById(anonymous.id);
    for (let attempt = 0; attempt < RESEND_PER_HOUR; attempt += 1) {
      // Lokalno Supabase traži sekundu razmaka između dva e-maila istom korisniku.
      await new Promise((resolve) => setTimeout(resolve, 1200));
      expect(await resendConfirmation()).toEqual({ status: "sent", email });
    }
    const after = await admin.auth.admin.getUserById(anonymous.id);
    expect(after.data.user?.new_email).toBe(email);
    expect(after.data.user?.email_change_sent_at).not.toBe(before.data.user?.email_change_sent_at);
    expect(after.data.user?.is_anonymous).toBe(true);
    expect(await resendConfirmation()).toEqual({ status: "rate" });
  });

  it("bez adrese koja čeka potvrdu i potvrđenom korisniku ne šalje ništa", async () => {
    const anonymous = await createAnonymousUser();
    as(anonymous, true);
    expect(await resendConfirmation()).toEqual({ status: "failed" });
    as(owner);
    expect(await resendConfirmation()).toEqual({ status: "failed" });
    as(null);
    expect(await resendConfirmation()).toEqual({ status: "failed" });
  });
});
