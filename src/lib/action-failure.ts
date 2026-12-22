import { unstable_rethrow } from "next/navigation";

/**
 * Omot poslužiteljske akcije za `useActionState`. Kad zahtjev ne stigne do poslužitelja (prekid veze)
 * ili akcija baci iznimku, React bi otvorio stranicu greške i uklonio obrazac zajedno s upisanim.
 * Ovako obrazac ostaje i dobiva stanje s porukom. Preusmjeravanja i „nije pronađeno” idu dalje.
 */
export function catchFailure<State>(
  action: (state: State, formData: FormData) => Promise<State>,
  onFailure: (previous: State, formData: FormData) => State,
): (state: State, formData: FormData) => Promise<State> {
  return async (state, formData) => {
    try {
      return await action(state, formData);
    } catch (error) {
      unstable_rethrow(error);
      return onFailure(state, formData);
    }
  };
}
