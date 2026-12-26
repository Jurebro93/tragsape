import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Zapis dnevnog posla i dojave vlasniku servisa: posao koji nije prošao i deploy koji je pao. Dijelovi posla
 * se podmeću; zapis u bazi i pravilo „jednom po ključu" rade nad lokalnim Supabaseom.
 */

const parts = vi.hoisted(() => ({
  reminders: vi.fn(),
  gifts: vi.fn(),
  anniversaries: vi.fn(),
  purge: vi.fn(),
  offers: vi.fn(),
  receipts: vi.fn(),
  issues: vi.fn(),
  photoNotices: vi.fn(),
  photoPurge: vi.fn(),
  stripe: vi.fn(),
  sendEmail: vi.fn(),
}));
vi.mock("@/server/owner/reminders", () => ({ sendDueReminders: parts.reminders }));
vi.mock("@/server/checkout/after-payment", () => ({ sendDueGifts: parts.gifts }));
vi.mock("@/server/meadow", () => ({ sendDueAnniversaries: parts.anniversaries, purgePendingFlowers: parts.purge }));
vi.mock("@/server/owner/upgrade-offer", () => ({ sendUpgradeOffers: parts.offers }));
vi.mock("@/server/checkout/receipt", () => ({ sendDueReceipts: parts.receipts }));
vi.mock("@/server/checkout/order-alerts", () => ({ sendDueOrderIssues: parts.issues, checkPendingOrders: parts.stripe }));
vi.mock("@/server/pet-photos", () => ({ sendDuePetPhotoNotices: parts.photoNotices, purgePetPhotos: parts.photoPurge }));
vi.mock("@/server/email/send", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/server/email/send")>()),
  sendEmail: parts.sendEmail,
}));

import { POST as deployFailed } from "@/app/api/cron/deploy/route";
import { POST as dailyJob } from "@/app/api/cron/podsjetnici/route";
import { zagrebDay } from "@/lib/time";
import { adminPanel } from "@/messages/hr/admin-panel";
import { describeDailyRun, type DailyRun } from "@/server/admin/system";
import { adminClient } from "./helpers/supabase";

const SECRET = "tajna-za-test-dojava";
const admin = adminClient();
const t = adminPanel.system;
const dailyKey = `dnevni-posao:${zagrebDay()}`;
const commit = crypto.randomUUID().replaceAll("-", "").padEnd(40, "0");

function request(path: string, body?: unknown, secret = SECRET): Request {
  return new Request(`http://localhost:3000/api/cron/${path}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${secret}`, "content-type": "application/json" },
    body: body === undefined ? undefined : typeof body === "string" ? body : JSON.stringify(body),
  });
}

async function storedRun(): Promise<DailyRun> {
  const { data, error } = await admin
    .from("job_runs")
    .select("finished_at, ok, last_ok_at, summary, failed_parts")
    .eq("job", "dnevni")
    .single();
  expect(error).toBeNull();
  return data!;
}

const cleanUp = () => admin.from("service_notices").delete().in("key", [dailyKey, `deploy:${commit}`]);

beforeEach(async () => {
  process.env.CRON_SECRET = SECRET;
  vi.clearAllMocks();
  parts.reminders.mockResolvedValue({ date: zagrebDay(), memorials: 0, due: 2, sent: 2, alreadySent: 0, withoutEmail: 0, failed: 0 });
  parts.gifts.mockResolvedValue({ sent: 1, failed: 0 });
  parts.anniversaries.mockResolvedValue(3);
  parts.purge.mockResolvedValue(0);
  parts.offers.mockResolvedValue({ candidates: 0, sent: 0, skipped: 0, failed: 0 });
  parts.receipts.mockResolvedValue({ sent: 4, failed: 0 });
  parts.issues.mockResolvedValue({ sent: 0, failed: 0 });
  parts.photoNotices.mockResolvedValue({ sent: 1, failed: 0 });
  parts.photoPurge.mockResolvedValue({ deleted: 2, failed: 0 });
  parts.stripe.mockResolvedValue({ checked: 5, paid: 0, failed: 0 });
  parts.sendEmail.mockResolvedValue(true);
  await cleanUp();
});

afterAll(async () => {
  await cleanUp();
  await admin.from("job_runs").delete().eq("job", "dnevni");
});

describe("dnevni posao", () => {
  it("uspješno pokretanje se zapisuje sa zbrojem i ne javlja se e-mailom", async () => {
    const response = await dailyJob(request("podsjetnici"));
    expect(response.status).toBe(200);
    const run = await storedRun();
    expect(run).toMatchObject({ ok: true, failed_parts: [], summary: { gifts: { sent: 1 }, petPhotos: { sent: 1, deleted: 2, failed: 0 }, stripe: { checked: 5 } } });
    expect(run.last_ok_at).toBe(run.finished_at);
    expect(parts.sendEmail).not.toHaveBeenCalled();

    const shown = describeDailyRun(run, new Date(run.finished_at).getTime() + 1000);
    expect(shown.ok).toBe(true);
    expect(shown.detail).toContain("godišnji podsjetnici 2, pokloni 1, podsjetnici s livade 3, ponude Memorijala 0, potvrde kupnje 4, obavijesti o fotografijama 1.");
    expect(shown.detail).toContain("pregledano narudžbi na čekanju 5, plaćeno a neispunjeno 0");
  });

  it("kad Stripe ili dio slanja padne, ostalo se obavi, zapis kaže što, a e-mail stiže jednom dnevno", async () => {
    await dailyJob(request("podsjetnici"));
    const success = await storedRun();
    const silenced = vi.spyOn(console, "error").mockImplementation(() => {});
    parts.stripe.mockRejectedValue(new Error("Stripe ne odgovara"));
    parts.offers.mockResolvedValue({ candidates: 1, sent: 0, skipped: 0, failed: 1 });
    try {
      const response = await dailyJob(request("podsjetnici"));
      expect(response.status).toBe(500);
      expect(await response.json()).toMatchObject({ ok: false, errors: ["stripe"], gifts: { sent: 1 }, receipts: { sent: 4 }, stripe: null });
      // Ponovljeni pozivi istog dana ne šalju nove poruke.
      await dailyJob(request("podsjetnici"));
    } finally {
      silenced.mockRestore();
    }
    const run = await storedRun();
    expect(run).toMatchObject({ ok: false, failed_parts: ["stripe", "offers"], last_ok_at: success.last_ok_at });
    expect(parts.sendEmail).toHaveBeenCalledTimes(1);
    const mail = parts.sendEmail.mock.calls[0][0];
    expect(mail.to).toBe("info@tragsape.com");
    expect(mail.text).toContain("Nije prošlo: provjera sa Stripeom, ponude Memorijala.");
    // Tekst greške ostaje u dnevniku poslužitelja.
    expect(JSON.stringify([mail, run])).not.toContain("ne odgovara");

    const shown = describeDailyRun(run, new Date(run.finished_at).getTime() + 1000);
    expect(shown.ok).toBe(false);
    expect(shown.detail).toContain("Nije prošlo do kraja: provjera sa Stripeom, ponude Memorijala.");
    expect(shown.detail).toContain("Zadnji put bez greške:");
  });

  it("neposlana ponuda ili potvrda ne traži ponovni poziv, ali vlasnik za nju zna", async () => {
    parts.receipts.mockResolvedValue({ sent: 0, failed: 1 });
    const response = await dailyJob(request("podsjetnici"));
    expect(response.status).toBe(200);
    expect((await storedRun()).failed_parts).toEqual(["receipts"]);
    expect(parts.sendEmail).toHaveBeenCalledTimes(1);
  });

  it("fotografija ljubimca koja se nije dala obrisati javlja se vlasniku, a pad cijelog dijela traži ponovni poziv", async () => {
    parts.photoPurge.mockResolvedValue({ deleted: 0, failed: 1 });
    expect((await dailyJob(request("podsjetnici"))).status).toBe(200);
    const run = await storedRun();
    expect(run.failed_parts).toEqual(["pet-photos"]);
    expect(describeDailyRun(run, new Date(run.finished_at).getTime() + 1000).detail).toContain("Nije prošlo do kraja: fotografije ljubimaca.");
    const silenced = vi.spyOn(console, "error").mockImplementation(() => {});
    parts.photoNotices.mockRejectedValue(new Error("baza"));
    try {
      expect((await dailyJob(request("podsjetnici"))).status).toBe(500);
    } finally {
      silenced.mockRestore();
    }
    // Sve ostalo, i ono poslije fotografija, ipak je obavljeno i zapisano.
    expect((await storedRun()).summary).toMatchObject({ gifts: { sent: 1 }, receipts: { sent: 4 }, petPhotos: null, stripe: { checked: 5 } });
  });

  it("dojava koja nije otišla pokušava se ponovno pri idućem pozivu", async () => {
    const silenced = vi.spyOn(console, "error").mockImplementation(() => {});
    parts.gifts.mockResolvedValue({ sent: 0, failed: 1 });
    parts.sendEmail.mockResolvedValueOnce(false);
    try {
      for (let attempt = 0; attempt < 3; attempt += 1) {
        await dailyJob(request("podsjetnici"));
      }
    } finally {
      silenced.mockRestore();
    }
    expect(parts.sendEmail).toHaveBeenCalledTimes(2);
  });

  it("stanje sustava upozorava kad posao nije pokrenut i kad je netko platio, a nije dobio", () => {
    const at = "2026-12-22T06:15:00Z";
    const run: DailyRun = { finished_at: at, ok: true, last_ok_at: at, failed_parts: [], summary: { stripe: { checked: 1, paid: 1, failed: 0 } } };
    const soon = new Date(at).getTime() + 3600_000;
    expect(describeDailyRun(null, soon)).toEqual({ ok: false, detail: t.daily.never });
    expect(describeDailyRun(run, soon).ok).toBe(false);
    expect(describeDailyRun({ ...run, summary: {} }, soon).ok).toBe(true);
    const late = describeDailyRun({ ...run, summary: {} }, soon + 26 * 3600_000);
    expect(late.ok).toBe(false);
    expect(late.detail).toContain(t.daily.stale);
  });
});

describe("dojava o deployu koji je pao", () => {
  it("traži tajnu i prima samo oznaku commita i poznat korak", async () => {
    expect((await deployFailed(request("deploy", { commit, step: "lint" }, "pogresna"))).status).toBe(401);
    for (const body of [{ commit: "abc", step: "lint" }, { commit, step: "nešto drugo" }, { commit }, "nije json"]) {
      expect((await deployFailed(request("deploy", body))).status).toBe(400);
    }
    delete process.env.CRON_SECRET;
    expect((await deployFailed(request("deploy", { commit, step: "lint" }))).status).toBe(503);
    expect(parts.sendEmail).not.toHaveBeenCalled();
  });

  it("šalje jedan e-mail po commitu", async () => {
    const first = await deployFailed(request("deploy", { commit, step: "tipovi" }));
    expect([first.status, await first.json()]).toEqual([200, { outcome: "sent" }]);
    const second = await deployFailed(request("deploy", { commit, step: "izgradnja" }));
    expect([second.status, await second.json()]).toEqual([200, { outcome: "skipped" }]);
    expect(parts.sendEmail).toHaveBeenCalledTimes(1);
    const mail = parts.sendEmail.mock.calls[0][0];
    expect(mail.to).toBe("info@tragsape.com");
    expect(mail.text).toContain(t.deploy.steps.tipovi);
    expect(mail.text).toContain(commit.slice(0, 7));
    expect(mail.html).not.toContain(SECRET);
    expect(mail.text).toContain(t.deploy.stays);
  });

  it("verzija koja se ne javi nakon pokretanja bila je uživo, pa dojava ne kaže da posjetitelji nisu ništa primijetili", async () => {
    expect((await deployFailed(request("deploy", { commit, step: "pokretanje" }))).status).toBe(200);
    const mail = parts.sendEmail.mock.calls[0][0];
    expect(mail.text).toContain(t.deploy.restored);
    expect(mail.text).not.toContain("ništa ne primjećuju");
  });

  it("javlja i kad baza ne odgovara, a isti proces to ne ponavlja ni kad se baza vrati", async () => {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    process.env.NEXT_PUBLIC_SUPABASE_URL = "http://127.0.0.1:1";
    const silenced = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const outage = commit.replace(/^./, "f");
      const report = async () => (await deployFailed(request("deploy", { commit: outage, step: "lint" }))).json();
      expect(await report()).toEqual({ outcome: "sent" });
      expect(await report()).toEqual({ outcome: "skipped" });
      process.env.NEXT_PUBLIC_SUPABASE_URL = url;
      expect(await report()).toEqual({ outcome: "skipped" });
      expect(parts.sendEmail).toHaveBeenCalledTimes(1);
    } finally {
      process.env.NEXT_PUBLIC_SUPABASE_URL = url;
      silenced.mockRestore();
    }
  });
});
