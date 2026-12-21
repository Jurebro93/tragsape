import type { Metadata } from "next";
import { ExampleIllustration } from "@/components/memorial/example-illustration";
import { MemorialScreen } from "@/components/memorial/memorial-screen";
import { PageBeacon } from "@/components/page-beacon";
import { exampleMemorial } from "@/lib/example-memorials";
import { ExamplePaidNote } from "./paid-note";

export const metadata: Metadata = {
  title: "Primjer memorijala",
  description: "Pogledaj kako izgleda spomen-stranica na Tragu šape. Ljubimac na ovom primjeru je izmišljen.",
};

/**
 * Izmišljeni ljubimac, jasno označen kao primjer. Podaci spomena ne dolaze iz baze; iz nje je samo
 * cijena Memorijala u napomeni o tome što je na primjeru plaćeno.
 */
export default function ExamplePage() {
  const view = exampleMemorial("medo");
  return (
    <>
      <MemorialScreen
        view={view}
        mode="example"
        notice={<ExamplePaidNote view={view} />}
        illustration={<ExampleIllustration pet="medo" />}
      />
      <PageBeacon page="/primjer" />
    </>
  );
}
