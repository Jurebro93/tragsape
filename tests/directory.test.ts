import { describe, expect, it } from "vitest";
import corrections from "../content/imenik/ispravci.json";
import data from "../content/imenik/veterinari.json";
import {
  entriesOfGroup,
  groupByCounty,
  groupOfEntry,
  groupOfKind,
  directoryEmail,
  mapsUrl,
  phoneNumbers,
  searchIndexKey,
  searchKey,
  VET_ENTRY_PAGES_INDEXED,
  VET_GROUPS,
  type VetEntry,
} from "@/lib/directory";

import { plural } from "@/lib/text";
import { directory as messages } from "@/messages/hr/directory";
import { listVets } from "@/server/directory";

const entries = data.entries as VetEntry[];

describe("imenik veterinara", () => {
  it("svaka ustanova ima jedinstven id, naziv, grad i županiju", () => {
    const ids = new Set(entries.map((entry) => entry.id));
    expect(ids.size).toBe(entries.length);
    for (const entry of entries) {
      expect(entry.id).toMatch(/^[a-z0-9-]+$/);
      expect(entry.name.length).toBeGreaterThan(2);
      expect(entry.city.length).toBeGreaterThan(1);
      expect(entry.countySlug).toMatch(/^[a-z-]+$/);
    }
  });

  it("svaka ustanova je na točno jednoj stranici po vrsti", () => {
    const total = VET_GROUPS.reduce((sum, group) => sum + entriesOfGroup(entries, group).length, 0);
    expect(total).toBe(entries.length);
    expect(groupOfKind("bolnica")).toBe("klinike-i-bolnice");
  });

  it("farme i industrija imaju svoju stranicu i nisu među ambulantama", () => {
    const farm = { ...entries.find((entry) => entry.kind === "ambulanta")!, farm: true };
    expect(groupOfEntry(farm)).toBe("farme-i-industrija");
    expect(entriesOfGroup([farm], "ambulante")).toHaveLength(0);
    expect(entriesOfGroup([farm], "farme-i-industrija")).toHaveLength(1);
    expect(groupOfKind("ambulanta")).toBe("ambulante");
    const known = new Set(entries.map((entry) => entry.id));
    for (const item of corrections.farmAndIndustry) {
      expect(known.has(item.id)).toBe(true);
      expect(item.reason.length).toBeGreaterThan(20);
    }
  });

  it("Grad Zagreb je prvi, a zbroj po županijama odgovara ukupnom", () => {
    const groups = groupByCounty(entries);
    expect(groups[0].county).toBe("Grad Zagreb");
    expect(groups.reduce((sum, group) => sum + group.count, 0)).toBe(entries.length);
    expect(groups).toHaveLength(21);
  });

  it("web adrese su https, a e-mail nije u polju za web", () => {
    for (const entry of entries.filter((item) => item.website)) {
      expect(entry.website).toMatch(/^https:\/\/\S+$/);
    }
  });

  it("telefon iz upisnika daje poveznice za poziv", () => {
    expect(phoneNumbers("044/600-130; 091/5554-063")).toEqual([
      { label: "044/600-130", tel: "+38544600130" },
      { label: "091/5554-063", tel: "+385915554063" },
    ]);
    expect(phoneNumbers("")).toEqual([]);
  });

  it("brojevi odvojeni samo razmakom su zasebni, a razmak unutar broja ga ne dijeli", () => {
    expect(phoneNumbers("01/2915-988 091/545-7954").map((phone) => phone.tel)).toEqual(["+38512915988", "+385915457954"]);
    expect(phoneNumbers("091/568 0572")).toEqual([{ label: "091/568 0572", tel: "+385915680572" }]);
    expect(phoneNumbers("385/3526-9444")[0].tel).toBe("+38535269444");
    expect(phoneNumbers("+385 1 2092 136")[0].tel).toBe("+38512092136");
  });

  it("krnji broj se prikazuje, ali bez poveznice za poziv", () => {
    expect(phoneNumbers("051/703-060 091/603")).toEqual([
      { label: "051/703-060", tel: "+38551703060" },
      { label: "091/603", tel: null },
    ]);
    // Zagrebački broj ima sedam znamenki iza pozivnog; ovom jedna nedostaje.
    expect(phoneNumbers("01/638-433")).toEqual([{ label: "01/638-433", tel: null }]);
  });

  it("u cijelom imeniku svaka poveznica za poziv je broj koji se može nazvati, a e-mail prava adresa", () => {
    let withoutTel = 0;
    let withEmail = 0;
    for (const vet of listVets()) {
      for (const phone of phoneNumbers(vet.phone)) {
        if (phone.tel === null) withoutTel += 1;
        else expect(phone.tel, `${vet.id}: ${vet.phone}`).toMatch(/^\+385\d{7,9}$/);
      }
      const email = directoryEmail(vet.email);
      if (email) {
        withEmail += 1;
        expect(email, vet.id).toMatch(/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i);
      }
    }
    // Upisnik ima samo nekoliko krnjih brojeva; velik broj bi značio da dijeljenje ne radi.
    expect(withoutTel).toBeLessThan(10);
    expect(withEmail).toBeGreaterThan(300);
    for (const broken of ["ne", "vet.amb", "vetnovska@gmail", "ambulanta@vu.", "stanica.dd@", "vet.st.pk.@po.t-com-hr", "stanica.d.o.o.@vz.t-com.hr", ""]) {
      expect(directoryEmail(broken), broken).toBeNull();
    }
  });

  it("karta koristi koordinate, a bez njih adresu", () => {
    const base = { name: "Ambulanta", street: "Ilica 1", postalCode: "10000", city: "Zagreb" };
    expect(mapsUrl({ ...base, lat: 45.8, lng: 15.9 })).toContain("query=45.8,15.9");
    expect(mapsUrl({ ...base, lat: null, lng: null })).toContain(encodeURIComponent("Ilica 1"));
  });

  it("pretraga ne ovisi o dijakritici", () => {
    expect(searchKey("Čakovec Đakovo")).toBe("cakovec djakovo");
    for (const query of ["Đakovo", "djakovo", "dakovo"]) {
      expect(searchIndexKey("Đakovo")).toContain(searchKey(query));
    }
    for (const query of ["Đurđevac", "djurdjevac", "durdevac"]) {
      expect(searchIndexKey("Đurđevac")).toContain(searchKey(query));
    }
  });

  it("broj ustanova stoji uz pravi oblik riječi", () => {
    expect(plural(532, messages.vets.countyCount)).toBe("532 ustanove");
    expect(plural(21, messages.vets.countyCount)).toBe("21 ustanova");
    expect(plural(12, messages.vets.countyCount)).toBe("12 ustanova");
  });

  it("stranice pojedinih ustanova zasad nisu za tražilice", () => {
    expect(VET_ENTRY_PAGES_INDEXED).toBe(false);
  });
});

import cremation from "../content/imenik/krematoriji.json";
import { CREMATION_KINDS, type CremationEntry } from "@/lib/directory";

describe("krematoriji i groblja", () => {
  const entries = cremation as CremationEntry[];

  it("svaki unos ima vrstu, grad i barem jedan izvor s datumom pristupa", () => {
    for (const entry of entries) {
      expect(CREMATION_KINDS).toContain(entry.kind);
      expect(entry.city.length).toBeGreaterThan(1);
      expect(entry.sources.length).toBeGreaterThan(0);
      for (const source of entry.sources) {
        expect(source.url).toMatch(/^https:\/\//);
        expect(source.accessed_on).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      }
    }
  });

  it("nepotvrđena tvrtka se ne prikazuje", () => {
    const hidden = entries.filter((entry) => !entry.published);
    expect(hidden.map((entry) => entry.name)).toEqual(["MEMORIAL d.o.o."]);
  });
});
