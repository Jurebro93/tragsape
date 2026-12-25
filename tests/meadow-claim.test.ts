import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ClaimSheet } from "@/components/livada/claim-sheet";
import {
  checkEmailStep,
  checkPetStep,
  meadowHistoryState,
  openClaimDraft,
  readMeadowHistory,
  serverClaimErrors,
  settleSentDraft,
  type ClaimDraft,
} from "@/lib/meadow-claim";
import { meadow } from "@/messages/hr/meadow";

/** Obrazac za cvijet: što ostaje upisano, koja greška pripada kojem polju i što stoji u povijesti preglednika. */

const filled = (change: Partial<ClaimDraft> = {}): ClaimDraft => ({
  ...openClaimDraft(null, "Žućko", 1000),
  species: "macka",
  petal: "sljiva",
  email: "ana@primjer.hr",
  dedication: "Hvala za svako jutro.",
  consent: true,
  anniversary: true,
  ...change,
});

describe("obrazac za cvijet: upisano", () => {
  it("vrsta i privola nikad nisu unaprijed odabrane, a ime iz poveznice ili pretrage je upisano", () => {
    expect(openClaimDraft(null, "", 5)).toMatchObject({ name: "", species: null, consent: false, newsletter: false, anniversary: false, startedAt: 5 });
    expect(openClaimDraft(null, "Tea", 5)).toMatchObject({ name: "Tea", species: null });
  });

  it("nakon slučajnog zatvaranja vraća se sve upisano", () => {
    const draft = filled();
    expect(openClaimDraft(draft, "", 9000)).toBe(draft);
    expect(openClaimDraft(draft, "Žućko", 9000)).toBe(draft);
  });

  it("za drugo ime ostaje samo e-mail: posveta, vrsta i privola pripadaju onom ljubimcu", () => {
    const other = openClaimDraft(filled({ newsletter: true }), "Tea", 9000);
    expect(other).toEqual({ ...openClaimDraft(null, "Tea", 9000), email: "ana@primjer.hr" });
  });
});

describe("obrazac za cvijet: greške uz polja", () => {
  it("prvi korak traži ime i vrstu, i obje greške javlja odjednom", () => {
    expect(checkPetStep(openClaimDraft(null, "", 0))).toEqual({ name: "empty", species: "species" });
    expect(checkPetStep(filled({ name: "Rex <3" }))).toEqual({ name: "chars" });
    expect(checkPetStep(filled({ species: null }))).toEqual({ species: "species" });
    expect(checkPetStep(filled())).toEqual({});
  });

  it("drugi korak traži e-mail i privolu, a posvetu samo provjerava", () => {
    expect(checkEmailStep(filled({ email: "", consent: false }))).toEqual({ email: "email", consent: "consent" });
    expect(checkEmailStep(filled({ email: "ana@primjer" }))).toEqual({ email: "email" });
    expect(checkEmailStep(filled({ dedication: "Pogledaj reklama.hr" }))).toEqual({ dedication: "dedicationBlocked" });
    expect(checkEmailStep(filled({ dedication: "" }))).toEqual({});
  });

  it("greška s poslužitelja stoji uz svoje polje, a nepoznata uz gumb; svaka ima poruku", () => {
    expect(serverClaimErrors("blocked")).toEqual({ name: "blocked" });
    expect(serverClaimErrors("consent")).toEqual({ consent: "consent" });
    expect(serverClaimErrors("dedicationLong")).toEqual({ dedication: "dedicationLong" });
    expect(serverClaimErrors("limit")).toEqual({ form: "limit" });
    for (const unknown of ["invalid", "toString", undefined, 42]) {
      expect(serverClaimErrors(unknown)).toEqual({ form: "failed" });
    }
    for (const key of Object.keys(meadow.claim.errors)) {
      const message = Object.values(serverClaimErrors(key))[0];
      expect(message, key).toBe(key);
    }
  });
});

describe("obrazac za cvijet: slanje koje traje", () => {
  it("poslano se zaboravlja, pa se isti cvijet ne može poslati dvaput, ni kad je obrazac zatvoren usred slanja", () => {
    const sent = filled();
    expect(settleSentDraft(sent, true, sent)).toEqual({ confirm: true, draft: null });
    expect(settleSentDraft(sent, false, sent)).toEqual({ confirm: true, draft: null });
    // Ponovno otvoren obrazac s malo promijenjenim tekstom i dalje je isti cvijet.
    expect(settleSentDraft({ ...sent, dedication: "" }, true, sent)).toEqual({ confirm: true, draft: null });
  });

  it("obrazac u međuvremenu otvoren za drugog ljubimca ostaje upisan i ne prekida se", () => {
    const sent = filled();
    const other = openClaimDraft(sent, "Tea", 9000);
    expect(settleSentDraft(other, true, sent)).toEqual({ confirm: false, draft: other });
    expect(settleSentDraft(other, false, sent)).toEqual({ confirm: true, draft: other });
  });

  const sheet = (props: Partial<Parameters<typeof ClaimSheet>[0]>) =>
    renderToStaticMarkup(
      createElement(ClaimSheet, {
        step: 2,
        initial: filled(),
        result: null,
        busy: false,
        onBusy: () => {},
        onDraft: () => {},
        onNext: () => {},
        onBack: () => {},
        onSent: () => {},
        onClose: () => {},
        ...props,
      }),
    );

  it("gumb tijekom slanja nije isključen, da tipkovnica i čitač zaslona ne izgube mjesto", () => {
    const button = /<button type="submit"[^>]*>/.exec(sheet({ busy: true }))?.[0] ?? "";
    expect(button).toContain('aria-disabled="true"');
    expect(button).not.toMatch(/ disabled/);
    expect(sheet({ busy: true })).toContain(meadow.claim.sending);
    expect(/<button type="submit"[^>]*>/.exec(sheet({}))?.[0]).not.toContain("aria-disabled=");
  });

  it("potvrda pokazuje ono što je poslano, s poveznicom na cvijet i imenom samo iza znaka # prema izradi", () => {
    const html = sheet({ step: 3, result: { number: 57, dayKey: null, viewUrl: null } });
    expect(html).toContain(meadow.claim.sentTitle);
    expect(html).toContain('href="/livada?trag=57"');
    const create = /href="(\/izradi[^"]*)"/.exec(html)?.[1] ?? "";
    expect(create.split("#")[0]).not.toContain(encodeURIComponent("Žućko"));
    expect(create.split("#")[1]).toContain(encodeURIComponent("Žućko"));
  });
});

describe("obrazac za cvijet: povijest preglednika", () => {
  it("u zapisu su samo cijeli zaslon i broj koraka, bez ijednog podatka iz obrasca", () => {
    expect(meadowHistoryState({ full: false, claim: 1 })).toEqual({ livadaClaim: 1 });
    expect(meadowHistoryState({ full: true, claim: 2 })).toEqual({ livadaFull: true, livadaClaim: 2 });
    expect(meadowHistoryState({ full: false, claim: 0 })).toEqual({});
  });

  it("čita vlastite oznake uz stanje Nexta, a sve drugo je obična livada", () => {
    expect(readMeadowHistory({ __NA: true, livadaFull: true, livadaClaim: 1 })).toEqual({ full: true, claim: 1 });
    for (const state of [null, undefined, "x", {}, { livadaClaim: 3 }, { livadaClaim: "1", livadaFull: "da" }]) {
      expect(readMeadowHistory(state)).toEqual({ full: false, claim: 0 });
    }
  });
});
