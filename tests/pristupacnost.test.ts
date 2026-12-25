import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { MeadowConfirmForm } from "@/components/livada/confirm-form";
import { Field, Input, invalidProps, Select } from "@/components/ui/field";
import { meadow } from "@/messages/hr/meadow";

/** Tipkovnica i čitač zaslona: greška pripada polju, izbornik izgleda kao izbornik, a izbor kolačića dolazi prvi. */

describe("polja obrasca", () => {
  it("greška je povezana s poljem i najavljena", () => {
    const html = renderToStaticMarkup(
      Field({ label: "Ime", htmlFor: "name", error: "Upiši ime ljubimca.", children: createElement(Input, { id: "name", ...invalidProps("name", "Upiši ime ljubimca.") }) }),
    );
    expect(html).toContain('aria-invalid="true"');
    expect(html).toContain('aria-describedby="name-greska"');
    expect(html).toMatch(/<p id="name-greska"[^>]*role="alert"/);
    expect(invalidProps("name", undefined)).toEqual({});
  });

  it("padajući izbornik ima strelicu koja ne hvata dodir i nije u popisu za čitač zaslona", () => {
    const html = renderToStaticMarkup(createElement(Select, { name: "vrsta" }, createElement("option", null, "pas")));
    expect(html).toMatch(/<select[^>]*name="vrsta"/);
    expect(html).toMatch(/<svg[^>]*aria-hidden="true"[^>]*pointer-events-none/);
  });
});

describe("redoslijed na stranici", () => {
  it("izbor kolačića je u kodu prije sadržaja, pa se tipkom Tab do njega dolazi odmah", () => {
    const layout = readFileSync("src/app/layout.tsx", "utf8");
    expect(layout.indexOf("<CookieNotice />")).toBeGreaterThan(0);
    expect(layout.indexOf("<CookieNotice />")).toBeLessThan(layout.indexOf("{children}"));
  });

  it("stranica za potvrdu adrese ima jedan naslov, a uputa stoji samo uz gumb", () => {
    const html = renderToStaticMarkup(createElement(MeadowConfirmForm, { token: "x", action: async (state) => state }));
    expect(html.match(/<h1/g)).toHaveLength(1);
    expect(html).toContain(meadow.confirm.title);
    expect(html).toContain(meadow.confirm.body);
    expect(readFileSync("src/app/livada/potvrda/page.tsx", "utf8")).not.toContain("<h1");
  });
});
