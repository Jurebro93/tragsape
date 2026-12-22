import { Suspense } from "react";
import { SectionBeacon } from "@/components/page-beacon";

/** Samo brojač otvaranja imenika; izgled stranica ostaje na njima. */
export default function DirectoryLayout({ children }: LayoutProps<"/imenik">) {
  return (
    <>
      {children}
      <Suspense fallback={null}>
        <SectionBeacon section="/imenik" />
      </Suspense>
    </>
  );
}
