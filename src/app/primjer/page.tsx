import type { Metadata } from "next";
import { PageBeacon } from "@/components/page-beacon";
import { ExampleView } from "./example-view";

export const metadata: Metadata = {
  title: "Primjer memorijala",
  description: "Pogledaj kako izgleda spomen-stranica na Tragu šape. Ljubimac na ovom primjeru je izmišljen.",
};

/**
 * Izmišljeni ljubimac, jasno označen kao primjer, s prekidačem „besplatni spomen / Memorijal".
 * Podaci spomena ne dolaze iz baze; iz nje su samo cijene.
 */
export default function ExamplePage() {
  return (
    <>
      <ExampleView pet="medo" />
      <PageBeacon page="/primjer" />
    </>
  );
}
