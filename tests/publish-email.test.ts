import { afterAll, describe, expect, it } from "vitest";
import { adminClient, cleanupUsers, createAnonymousUser, createDraft } from "./helpers/supabase";

/**
 * Objava uz upisani e-mail (odluka vlasnika 14. 12. 2026.): anonimni vlasnik nacrta objavljuje tek
 * kad je upisao adresu, a potvrđuje je poslije. Provjereno nad lokalnim Supabaseom.
 */

const admin = adminClient();

afterAll(async () => {
  await cleanupUsers();
});

describe("objava anonimnog vlasnika", () => {
  it("bez upisane adrese baza odbija objavu, s upisanom adresom objavljuje", async () => {
    const anonymous = await createAnonymousUser();
    const id = await createDraft(anonymous.client, "Proba");

    const without = await anonymous.client.rpc("publish_memorial", { p_id: id });
    expect(without.error?.message).toContain("email_required");

    const email = `objava-${crypto.randomUUID().slice(0, 8)}@test.tragsape.local`;
    expect((await anonymous.client.auth.updateUser({ email })).error).toBeNull();
    const user = await admin.auth.admin.getUserById(anonymous.id);
    // Adresa čeka potvrdu: korisnik je i dalje anoniman i nema potvrđenu adresu.
    expect(user.data.user?.is_anonymous).toBe(true);
    expect(user.data.user?.email ?? "").toBe("");

    const published = await anonymous.client.rpc("publish_memorial", { p_id: id });
    expect(published.error).toBeNull();
    expect(typeof published.data).toBe("string");
    const { data } = await admin.from("memorials").select("status, owner_id").eq("id", id).single();
    expect(data).toEqual({ status: "published", owner_id: anonymous.id });
  });

  it("tuđi nacrt ne može objaviti ni s upisanom adresom", async () => {
    const ownerUser = await createAnonymousUser();
    const other = await createAnonymousUser();
    const id = await createDraft(ownerUser.client, "Tuđi");
    expect((await other.client.auth.updateUser({ email: `tudji-${crypto.randomUUID().slice(0, 8)}@test.tragsape.local` })).error).toBeNull();
    const result = await other.client.rpc("publish_memorial", { p_id: id });
    expect(result.error?.message).toContain("not_found");
  });
});
