"use client";

import { Button } from "@/components/ui/button";
import { meadow } from "@/messages/hr/meadow";
import { CLAIM_EVENT } from "./use-claim";

/** Gumb „Ostavi cvijet besplatno” izvan same livade (na dnu stranice): otvara isti obrazac. */
export function ClaimButton({ variant = "primary", className }: { variant?: "primary" | "secondary"; className?: string }) {
  return (
    <Button variant={variant} className={className} onClick={() => window.dispatchEvent(new Event(CLAIM_EVENT))}>
      {meadow.claim.open}
    </Button>
  );
}
