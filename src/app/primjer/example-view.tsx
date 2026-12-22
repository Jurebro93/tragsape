import { ExampleTiers } from "@/components/examples/tier-switch";
import { ExampleIllustration } from "@/components/memorial/example-illustration";
import { MemorialScreen } from "@/components/memorial/memorial-screen";
import { asFreeExample, exampleMemorial } from "@/lib/example-memorials";
import type { ExamplePetKey } from "@/lib/examples";
import { ExamplePackagesNote, ExampleSwitchNote } from "./paid-note";

/**
 * Stranica primjera: isti izmišljeni ljubimac kao Memorijal i kao besplatni spomen. Obje inačice
 * crta ista komponenta kao pravi spomen, pa besplatna pokazuje točno ono što besplatni spomen
 * pokazuje. Podaci spomena nisu iz baze; iz nje su samo cijene.
 */
export function ExampleView({ pet }: { pet: ExamplePetKey }) {
  const view = exampleMemorial(pet);
  const shared = {
    mode: "example",
    notice: <ExampleSwitchNote />,
    illustration: <ExampleIllustration pet={pet} />,
  } as const;
  return (
    <ExampleTiers
      paid={<MemorialScreen view={view} markPaid closing={<ExamplePackagesNote view={view} />} {...shared} />}
      free={<MemorialScreen view={asFreeExample(view)} closing={<ExamplePackagesNote view={view} free />} {...shared} />}
    />
  );
}
