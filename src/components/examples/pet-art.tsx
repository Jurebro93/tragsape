/* eslint-disable @next/next/no-img-element -- statične slike već su pripremljene u veličini u kojoj se prikazuju (WebP) */
import type { ExamplePetKey } from "@/lib/examples";
import { marketing } from "@/messages/hr/marketing";

/**
 * Slike izmišljenih ljubimaca iz primjera, koje je dao vlasnik (2. 12. 2026.). Kvadratne (480 px)
 * su za naslovnicu i kartice, šire (1200 × 900) za portret na stranici primjera spomena.
 * Ljubimci ne postoje; svugdje gdje se prikazuju stoji oznaka „Primjer".
 */

const SIZES = {
  square: { dir: "naslovnica", width: 480, height: 480 },
  wide: { dir: "memorijali", width: 1200, height: 900 },
} as const;

export function petArtSrc(pet: ExamplePetKey, variant: keyof typeof SIZES = "square"): string {
  return `/primjeri/${SIZES[variant].dir}/${pet}.webp`;
}

export function PetArt({
  pet,
  decorative = false,
  variant = "square",
  priority = false,
}: {
  pet: ExamplePetKey;
  decorative?: boolean;
  variant?: keyof typeof SIZES;
  priority?: boolean;
}) {
  const size = SIZES[variant];
  return (
    <img
      src={petArtSrc(pet, variant)}
      width={size.width}
      height={size.height}
      alt={decorative ? "" : marketing.examplePhotos[pet]}
      loading={priority ? "eager" : "lazy"}
      fetchPriority={priority ? "high" : undefined}
      decoding="async"
      className="size-full object-cover"
    />
  );
}
