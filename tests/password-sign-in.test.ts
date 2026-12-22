import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Viewer } from "@/server/auth";
import type { Client } from "./helpers/supabase";

/**
 * Prijava lozinkom prenosi nacrt anonimnog korisnika na račun, kao i prijava kodom: lozinka zamijeni
 * anonimnu sesiju, pa bi nacrt bez toga zauvijek ostao nedostupan.
 */

const session: { viewer: Viewer | null; client: Client | null } = { viewer: null, client: null };
const jar = vi.hoisted(() => new Map<string, string>());

vi.mock("next/navigation", () => ({
  redirect: vi.fn((url: string) => {
    throw new Error(`REDIRECT:${url}`);
  }),
}));
vi.mock("next/headers", () => ({
  headers: async () => new Headers({ "x-forwarded-for": `198.51.100.${crypto.randomUUID()}` }),
  cookies: async () => ({
    get: (name: string) => (jar.has(name) ? { name, value: jar.get(name) } : undefined),
    set: (name: string, value: string) => jar.set(name, value),
    delete: (name: string) => jar.delete(name),
  }),
}));
vi.mock("@/server/auth", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/server/auth")>()),
  getViewer: vi.fn(async () => session.viewer),
}));
vi.mock("@/server/supabase/session", () => ({ createSessionClient: async () => session.client }));

import { passwordSignInAction } from "@/app/prijava/actions";
import { CLAIM_COOKIE } from "@/lib/claim";
import { adminClient, cleanupUsers, createAnonymousUser, createDraft, createUser } from "./helpers/supabase";

process.env.HASH_SECRET ??= "tajna-za-testove";
const admin = adminClient();
const PASSWORD = "dovoljno-duga-lozinka";

async function account(label: string) {
  const user = await createUser(label);
  const { error } = await admin.auth.admin.updateUserById(user.id, { password: PASSWORD });
  expect(error).toBeNull();
  return user;
}

async function visitorWithDraft() {
  const anonymous = await createAnonymousUser();
  const id = await createDraft(anonymous.client, "Luna");
  session.viewer = { id: anonymous.id, email: null, isAnonymous: true };
  session.client = anonymous.client;
  return { anonymous, id };
}

function form(values: Record<string, string>): FormData {
  const data = new FormData();
  for (const [name, value] of Object.entries(values)) {
    data.set(name, value);
  }
  return data;
}

const ownerOf = async (id: string) => (await admin.from("memorials").select("owner_id").eq("id", id).single()).data?.owner_id;
const idle = { email: "", error: null };

beforeEach(() => {
  jar.clear();
});

afterAll(async () => {
  await cleanupUsers();
});

describe("prijava lozinkom", () => {
  it("prenosi započeti nacrt na račun i vodi na stranicu na koju je posjetitelj krenuo", async () => {
    const user = await account("lozinka-nacrt");
    const { anonymous, id } = await visitorWithDraft();

    // Pogrešna lozinka ništa ne mijenja: nacrt ostaje posjetitelju.
    const wrong = await passwordSignInAction(idle, form({ email: user.email, password: "pogresna-lozinka", next: "" }));
    expect(wrong.error).not.toBeNull();
    expect(await ownerOf(id)).toBe(anonymous.id);

    await expect(
      passwordSignInAction(idle, form({ email: user.email, password: PASSWORD, next: "/poklon/abc123" })),
    ).rejects.toThrow("REDIRECT:/poklon/abc123");
    expect(await ownerOf(id)).toBe(user.id);
  });

  it("koristi token koji već čeka u kolačiću i ne poništava ga pogrešnom lozinkom", async () => {
    const user = await account("lozinka-kolacic");
    const { id } = await visitorWithDraft();
    const { data: token } = await session.client!.rpc("create_draft_claim");
    jar.set(CLAIM_COOKIE, token!);

    await passwordSignInAction(idle, form({ email: user.email, password: "pogresna-lozinka", next: "" }));
    expect(jar.get(CLAIM_COOKIE)).toBe(token);
    await expect(passwordSignInAction(idle, form({ email: user.email, password: PASSWORD, next: "" }))).rejects.toThrow(
      "REDIRECT:/moji-ljubimci",
    );
    expect(await ownerOf(id)).toBe(user.id);
    expect(jar.has(CLAIM_COOKIE)).toBe(false);
  });
});
