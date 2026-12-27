import { isMeadowSpecies } from "@/lib/meadow";
import { checkEmail, checkPetName, checkSentence, PET_PHOTO_ERRORS, type PetPhotoError, type PetPhotoResponse } from "@/lib/pet-photos";

/** Polja redom kako stoje na stranici: fokus nakon provjere ide na prvo s greškom. */
export const PHOTO_FORM_FIELDS = ["photo", "name", "species", "living", "sentence", "email", "consent"] as const;
export type PhotoFormField = (typeof PHOTO_FORM_FIELDS)[number];

/** Greške po polju; `form` je greška cijelog slanja i stoji uz gumb. */
export type PhotoFormErrors = Partial<Record<PhotoFormField | "form", PetPhotoError>>;

/** Iste provjere kao na poslužitelju, da se greška vidi prije slanja fotografije preko mobilne mreže. */
export function checkPhotoForm(data: FormData, hasPhoto: boolean): PhotoFormErrors {
  const living = data.get("living");
  return {
    ...(hasPhoto ? {} : { photo: "photo" }),
    ...(checkPetName(data.get("name")).ok ? {} : { name: "name" }),
    ...(isMeadowSpecies(data.get("species")) ? {} : { species: "species" }),
    ...(living === "da" || living === "ne" ? {} : { living: "living" }),
    ...(checkSentence(data.get("sentence")).ok ? {} : { sentence: "sentence" }),
    ...(checkEmail(data.get("email")).ok ? {} : { email: "email" }),
    ...(data.get("consent") === "on" ? {} : { consent: "consent" }),
  };
}

/** Greška poslužitelja uz polje kojem pripada. */
export function serverPhotoErrors(error: PetPhotoError): PhotoFormErrors {
  if (error === "size" || error === "type") return { photo: error };
  return error === "rate" || error === "failed" ? { form: error } : { [error]: error };
}

/** Odgovor koji nije naš (stranica posrednika, prekinuta veza) vrijedi kao neuspjelo slanje. */
export function readPhotoResponse(body: unknown): PetPhotoResponse {
  const answer = typeof body === "object" && body !== null ? (body as { status?: unknown; no?: unknown; error?: unknown }) : {};
  if (answer.status === "sent") return { status: "sent", no: typeof answer.no === "number" ? answer.no : null };
  return { error: PET_PHOTO_ERRORS.find((key) => key === answer.error) ?? "failed" };
}
