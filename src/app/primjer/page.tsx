import type { Metadata } from "next";
import { PageBeacon } from "@/components/page-beacon";
import { marketing } from "@/messages/hr/marketing";
import { ExampleView } from "./example-view";

export const metadata: Metadata = {
  title: marketing.example.metaTitle,
  description: marketing.example.metaDescription,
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
