import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Viewer } from "@/server/auth";
import type { Client } from "./helpers/supabase";

// Sesija u testu: tko šalje obrazac i kojim klijentom piše u bazu.
const session: { viewer: Viewer | null; client: Client | null } = { viewer: null, client: null };

// Next u testovima ne radi: osvježavanje predmemorije se samo bilježi, a javni popisi čitaju izravno.
vi.mock("next/cache", () => ({ updateTag: vi.fn(), revalidateTag: vi.fn(), cacheLife: vi.fn(), cacheTag: vi.fn() }));
vi.mock("next/navigation", () => ({
  redirect: vi.fn((url: string) => {
    throw new Error(`REDIRECT:${url}`);
  }),
}));
vi.mock("@/server/auth", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/server/auth")>()),
  getViewer: vi.fn(async () => session.viewer),
}));
vi.mock("@/server/supabase/session", () => ({ createSessionClient: async () => session.client }));

import { updateTag } from "next/cache";
import { applyPackageAndPublishAction, publishPaidDraftAction } from "@/app/izradi/checkout-actions";
import { setVisibilityAction } from "@/app/moji-ljubimci/actions";
import sitemap from "@/app/sitemap";
import ShareImage from "@/app/spomen/[slug]/opengraph-image";
import { getPublicMemorialBySlug } from "@/server/memorials/access";
import { listLivada } from "@/server/memorials/livada";
import { adminClient, anonClient, cleanupUsers, createAnonymousUser, createDraft, createUser, type TestUser } from "./helpers/supabase";

/**
 * Paket koji već čeka na računu (poklon ili ranije plaćen) primjenjuje se uz izbor vidljivosti:
 * privatni i „samo s poveznicom” spomen ni na trenutak nije na javnim mjestima, a svaka promjena
 * vidljivosti osvježava i predmemoriju cvjetova Velike livade.
 */

const admin = adminClient();
let recipient: TestUser;
let buyer: TestUser;

function asViewer(user: { id: string; email?: string }, isAnonymous = false): Viewer {
  return { id: user.id, email: user.email ?? null, isAnonymous } as Viewer;
}

/** Poklonjeni Memorijal koji je primatelj preuzeo: pravo čeka na njegovu računu. */
async function waitingPackage(): Promise<string> {
  const { data: orderId, error } = await admin.rpc("create_order", {
    p_order: { user_id: buyer.id, email: null, subtotal_cents: 1900, discount_cents: 0, total_cents: 1900 },
    p_lines: [
      {
        kind: "gift",
        product_key: "memorial",
        unit_amount_cents: 1900,
        discount_cents: 0,
        total_cents: 1900,
        meta: { recipient_email: recipient.email, buyer_name: "Ana", message: "Mislim na tebe." },
      },
    ] as never,
  });
  if (error || !orderId) {
    throw new Error(error?.message ?? "narudžba nije stvorena");
  }
  const fulfilled = await admin.rpc("fulfill_order", {
    p_order_id: orderId,
    p_payment_intent: `pi_test_${crypto.randomUUID()}`,
    p_email: "kupac@test.tragsape.local",
  });
  if (fulfilled.error) {
    throw new Error(fulfilled.error.message);
  }
  const code = (fulfilled.data as { gifts: Array<{ code: string }> }).gifts[0].code;
  const redeemed = await recipient.client.rpc("redeem_gift", { p_code: code });
  if (redeemed.error || !redeemed.data) {
    throw new Error(redeemed.error?.message ?? "poklon nije preuzet");
  }
  return redeemed.data as string;
}

/** Nacrt s naslovnom fotografijom i dovoljno dugom posvetom: kao javan bi ušao i u sitemap. */
async function fullDraft(): Promise<string> {
  const id = await createDraft(recipient.client, "Testna Mrvica");
  const photo = await admin.from("memorial_photos").insert({ memorial_id: id, storage_path: `${id}/test.jpg` }).select("id").single();
  expect(photo.error).toBeNull();
  const { error } = await admin
    .from("memorials")
    .update({
      cover_photo_id: photo.data!.id,
      dedication: "Posveta koja je dovoljno duga da bi javni spomen bio ponuđen tražilicama, pa se razlika vidi samo po vidljivosti.",
    })
    .eq("id", id);
  expect(error).toBeNull();
  return id;
}

async function stored(id: string) {
  const { data } = await admin.from("memorials").select("tier, status, visibility, slug").eq("id", id).single();
  return data!;
}

/** Sva mjesta na kojima se javni spomen pojavljuje bez poveznice vlasnika. */
async function publicPlaces(id: string) {
  const { slug } = await stored(id);
  const { data: flower } = await admin.from("meadow_flowers").select("status").eq("memorial_id", id).maybeSingle();
  const { data: anonymous } = await anonClient().from("memorials").select("id").eq("id", id);
  const image = await ShareImage({ params: Promise.resolve({ slug }) }).catch(() => "rendered" as const);
  return {
    livada: (await listLivada(null, null, 0)).items.some((item) => item.id === id),
    sitemap: (await sitemap()).some((entry) => entry.url.endsWith(`/spomen/${slug}`)),
    publicView: (await getPublicMemorialBySlug(slug)) !== null,
    shareImage: image === "rendered" || image.status !== 404,
    flower: flower?.status === "visible",
    anonymous: (anonymous ?? []).length > 0,
  };
}
const nowhere = { livada: false, sitemap: false, publicView: false, shareImage: false, flower: false, anonymous: false };

function form(visibility?: string): FormData {
  const data = new FormData();
  if (visibility !== undefined) {
    data.set("visibility", visibility);
  }
  return data;
}

beforeAll(async () => {
  recipient = await createUser("paket-primatelj");
  buyer = await createUser("paket-kupac");
});

beforeEach(() => {
  session.viewer = asViewer(recipient);
  session.client = recipient.client;
  vi.mocked(updateTag).mockClear();
});

afterAll(async () => {
  await cleanupUsers();
});

describe("paket koji čeka na računu: izbor vidljivosti pri objavi", () => {
  it("poklonjeni Memorijal objavljen kao privatan ili „samo s poveznicom” nije na Livadi, u sitemapu ni u slici za dijeljenje", async () => {
    for (const visibility of ["private", "unlisted"] as const) {
      const memorialId = await fullDraft();
      const entitlementId = await waitingPackage();
      await expect(
        applyPackageAndPublishAction(memorialId, entitlementId, { error: null }, form(visibility)),
      ).rejects.toThrow("REDIRECT:/spomen/");
      expect(await stored(memorialId)).toMatchObject({ tier: "memorial", status: "published", visibility });
      expect(await publicPlaces(memorialId)).toEqual(nowhere);
      // Spomen nikad nije bio javan, pa cvijet na Velikoj livadi nije ni nastao.
      expect((await admin.from("meadow_flowers").select("id").eq("memorial_id", memorialId)).data).toEqual([]);
      for (const tag of [`memorial:${memorialId}`, "sitemap", "livada", "livada-tragovi"]) {
        expect(updateTag).toHaveBeenCalledWith(tag);
      }
    }
  });

  it("isti paket objavljen kao javan je na javnim mjestima; nepoznata vrijednost postaje javno", async () => {
    for (const sent of ["public", "svima-osim-susjedu", undefined]) {
      const memorialId = await fullDraft();
      const entitlementId = await waitingPackage();
      await expect(applyPackageAndPublishAction(memorialId, entitlementId, { error: null }, form(sent))).rejects.toThrow(
        "REDIRECT:/spomen/",
      );
      expect(await stored(memorialId)).toMatchObject({ tier: "memorial", status: "published", visibility: "public" });
      expect(await publicPlaces(memorialId)).toMatchObject({ livada: true, sitemap: true, publicView: true, flower: true, anonymous: true });
    }
  });

  it("paket primijenjen na već objavljen javni besplatni spomen uz „privatno” skida ga s javnih mjesta, adresa ostaje ista", async () => {
    const memorialId = await fullDraft();
    const published = await recipient.client.rpc("publish_memorial", { p_id: memorialId });
    expect(published.error).toBeNull();
    const before = await stored(memorialId);
    expect(await publicPlaces(memorialId)).toMatchObject({ livada: true, sitemap: true, publicView: true, flower: true, anonymous: true });
    const entitlementId = await waitingPackage();
    await expect(
      applyPackageAndPublishAction(memorialId, entitlementId, { error: null }, form("private")),
    ).rejects.toThrow(`REDIRECT:/spomen/${before.slug}`);
    expect(await stored(memorialId)).toMatchObject({ tier: "memorial", status: "published", visibility: "private", slug: before.slug });
    expect(await publicPlaces(memorialId)).toEqual(nowhere);
    expect(updateTag).toHaveBeenCalledWith("livada-tragovi");
  });

  it("tuđe pravo, tuđi spomen i anonimni korisnik ne prolaze i ništa ne objavljuju", async () => {
    const memorialId = await fullDraft();
    const entitlementId = await waitingPackage();

    const stranger = await createUser("paket-treci");
    const foreignDraft = await createDraft(stranger.client, "Tuđi");
    // Vlastito pravo na tuđi spomen.
    expect((await applyPackageAndPublishAction(foreignDraft, entitlementId, { error: null }, form("private"))).error).not.toBeNull();
    expect(await stored(foreignDraft)).toMatchObject({ tier: "free", status: "draft", visibility: "public" });

    // Tuđe pravo na vlastiti spomen.
    session.viewer = asViewer(stranger);
    session.client = stranger.client;
    expect((await applyPackageAndPublishAction(foreignDraft, entitlementId, { error: null }, form("private"))).error).not.toBeNull();
    expect(await stored(foreignDraft)).toMatchObject({ tier: "free", status: "draft" });

    // Anonimni korisnik: akcija staje prije baze.
    const anonymous = await createAnonymousUser();
    session.viewer = asViewer(anonymous, true);
    session.client = anonymous.client;
    expect((await applyPackageAndPublishAction(memorialId, entitlementId, { error: null }, form("private"))).error).not.toBeNull();
    expect(await stored(memorialId)).toMatchObject({ tier: "free", status: "draft" });
    const { data } = await admin.from("entitlements").select("status").eq("id", entitlementId).single();
    expect(data?.status).toBe("available");
  });
});

describe("nacrt koji već ima plaćeni paket", () => {
  async function paidDraft(): Promise<string> {
    const id = await fullDraft();
    const { error } = await recipient.client.rpc("apply_entitlement", { p_entitlement_id: await waitingPackage(), p_memorial_id: id });
    expect(error).toBeNull();
    return id;
  }

  it("objavljuje se s odabranom vidljivošću; privatan ni u jednom trenutku nije na javnim mjestima", async () => {
    for (const visibility of ["private", "unlisted"] as const) {
      const id = await paidDraft();
      await expect(publishPaidDraftAction(id, { error: null }, form(visibility))).rejects.toThrow("REDIRECT:/spomen/");
      expect(await stored(id)).toMatchObject({ tier: "memorial", status: "published", visibility });
      expect(await publicPlaces(id)).toEqual(nowhere);
      expect(updateTag).toHaveBeenCalledWith("livada-tragovi");
    }
    const id = await paidDraft();
    await expect(publishPaidDraftAction(id, { error: null }, form("public"))).rejects.toThrow("REDIRECT:/spomen/");
    expect(await publicPlaces(id)).toMatchObject({ livada: true, sitemap: true, publicView: true, flower: true });
  });

  it("bez jasnog odabira, za besplatni nacrt i za tuđi spomen ništa ne objavljuje", async () => {
    const id = await paidDraft();
    for (const visibility of [undefined, "svima-osim-susjedu"]) {
      expect((await publishPaidDraftAction(id, { error: null }, form(visibility))).error).not.toBeNull();
    }
    session.viewer = asViewer(buyer);
    session.client = buyer.client;
    expect((await publishPaidDraftAction(id, { error: null }, form("public"))).error).not.toBeNull();
    session.viewer = asViewer(recipient);
    session.client = recipient.client;
    expect(await stored(id)).toMatchObject({ status: "draft", tier: "memorial" });

    const freeId = await fullDraft();
    expect((await publishPaidDraftAction(freeId, { error: null }, form("public"))).error).not.toBeNull();
    expect(await stored(freeId)).toMatchObject({ status: "draft", tier: "free" });
  });
});

describe("promjena vidljivosti u računu", () => {
  it("javni plaćeni spomen koji postane privatan osvježava i predmemoriju cvjetova Velike livade", async () => {
    const memorialId = await fullDraft();
    const entitlementId = await waitingPackage();
    await expect(applyPackageAndPublishAction(memorialId, entitlementId, { error: null }, form("public"))).rejects.toThrow("REDIRECT:");
    expect((await publicPlaces(memorialId)).flower).toBe(true);
    vi.mocked(updateTag).mockClear();

    const data = new FormData();
    data.set("visibility", "private");
    expect(await setVisibilityAction(memorialId, { error: null }, data)).toEqual({ error: null, done: true });
    expect(await publicPlaces(memorialId)).toEqual(nowhere);
    for (const tag of [`memorial:${memorialId}`, "sitemap", "livada", "livada-tragovi"]) {
      expect(updateTag).toHaveBeenCalledWith(tag);
    }
  });
});
