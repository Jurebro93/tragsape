import { Suspense } from "react";
import { SectionBeacon } from "@/components/page-beacon";

/** Samo brojač otvaranja Vodiča; izgled stranica ostaje na njima. */
export default function GuideLayout({ children }: LayoutProps<"/vodic">) {
  return (
    <>
      {children}
      <Suspense fallback={null}>
        <SectionBeacon section="/vodic" />
      </Suspense>
    </>
  );
}
