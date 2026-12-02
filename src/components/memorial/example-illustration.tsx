import { PetArt } from "@/components/examples/pet-art";
import type { ExamplePetKey } from "@/lib/examples";

/** Portret izmišljenog ljubimca na stranici primjera spomena (šira slika, izrezana u krug). */
export function ExampleIllustration({ pet }: { pet: ExamplePetKey }) {
  return <PetArt pet={pet} variant="wide" priority />;
}
