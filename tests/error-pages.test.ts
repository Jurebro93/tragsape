import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

// Stilovi se u testu ne učitavaju; ispituje se samo ono što posjetitelj pročita i može dodirnuti.
vi.mock("@/app/globals.css", () => ({}));
vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: unknown }) => createElement("a", { href, ...rest }, children as never),
}));

import ErrorPage from "@/app/error";
import GlobalError from "@/app/global-error";
import Loading from "@/app/loading";
import { common } from "@/messages/hr/common";

/** Stranice greške i učitavanja: tekst iz središnjih poruka, bez pojedinosti greške pred posjetiteljem. */
describe("stranice greške i učitavanja", () => {
  const secret = new Error("lozinka baze: tajna123");

  it("greška u stranici nudi ponovni pokušaj i povratak, a ne prikazuje pojedinosti", () => {
    const html = renderToStaticMarkup(createElement(ErrorPage, { error: secret, retry: () => {} }));
    expect(html).toContain(common.errors.crashTitle);
    expect(html).toContain(common.errors.retry);
    expect(html).toContain('href="/"');
    expect(html).toContain("info@tragsape.com");
    expect(html).not.toContain("tajna123");
    expect(html).not.toContain("{email}");
  });

  it("greška u korijenskom okviru donosi vlastiti html na hrvatskom", () => {
    const html = renderToStaticMarkup(createElement(GlobalError, { error: secret, retry: () => {} }));
    expect(html).toMatch(/^<html lang="hr"/);
    expect(html).toContain("<body");
    expect(html).toContain(common.errors.crashTitle);
    expect(html).toContain(common.errors.retry);
    expect(html).not.toContain("tajna123");
  });

  it("učitavanje ima oznaku za čitače zaslona", () => {
    const html = renderToStaticMarkup(createElement(Loading));
    expect(html).toContain('role="status"');
    expect(html).toContain(`aria-label="${common.loading}"`);
  });
});
