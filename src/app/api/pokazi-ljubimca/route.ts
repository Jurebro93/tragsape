import { NextResponse } from "next/server";
import { isMeadowSpecies } from "@/lib/meadow";
import {
  checkEmail,
  checkPetName,
  checkSentence,
  MIN_FILL_MS,
  type PetPhotoError,
  type PetPhotoResponse,
} from "@/lib/pet-photos";
import { MAX_UPLOAD_BYTES, processPhoto } from "@/server/memorials/photos";
import { createPetPhoto } from "@/server/pet-photos";
import { declaresTooLarge, readPhotoForm } from "@/server/public/photo-form";
import { dailyIpHash, emailRateKey, releaseRateLimit, withinRateLimit } from "@/server/public/visitor";

const HOUR = 3600;
const DAY = 24 * HOUR;
/** Zahtjevi iz kojih se uopće čita tijelo (do 12 MB), i neispravni; veće od granice slanja, da ispravak polja ne smeta. */
const REQUESTS_PER_IP_PER_HOUR = 30;
const PHOTOS_PER_IP_PER_HOUR = 5;
const PHOTOS_PER_EMAIL_PER_DAY = 5;

function answer(body: PetPhotoResponse, status = 200) {
  return NextResponse.json(body, { status });
}

/**
 * Fotografija ljubimca za galeriju na /pokazi-ljubimca, gdje se vidi odmah. Bez računa i sesije, pa do obrade slike
 * (najskuplji korak) dolazi samo zahtjev koji je prošao sve jeftine provjere: veličinu, učestalost,
 * zamku, polja i dopuštenje. Na društvene mreže se ništa ne objavljuje samo; odlučuje admin.
 */
export async function POST(request: Request) {
  const refuse = (error: PetPhotoError, status = 400) => answer({ error }, status);
  if (declaresTooLarge(request)) {
    return refuse("size", 413);
  }
  const ipHash = dailyIpHash(request);
  if (!(await withinRateLimit(`pokazi-ljubimca-zahtjev:${ipHash}`, HOUR, REQUESTS_PER_IP_PER_HOUR))) {
    return refuse("rate", 429);
  }
  let form: FormData | null;
  try {
    form = await readPhotoForm(request);
  } catch {
    return refuse("failed");
  }
  if (!form) {
    return refuse("size", 413);
  }

  // Robot dobiva odgovor koji izgleda kao uspjeh, a ništa se ne sprema. Vrijeme koje nije broj je prekratko.
  if ((form.get("website") ?? "") !== "" || !(Number(form.get("elapsedMs")) >= MIN_FILL_MS)) {
    return answer({ status: "sent", no: null });
  }

  const file = form.get("file");
  if (!(file instanceof File) || file.size === 0) return refuse("photo");
  if (file.size > MAX_UPLOAD_BYTES) return refuse("size", 413);
  const name = checkPetName(form.get("name"));
  if (!name.ok) return refuse("name");
  const species = form.get("species");
  if (!isMeadowSpecies(species)) return refuse("species");
  const living = form.get("living");
  if (living !== "da" && living !== "ne") return refuse("living");
  const sentence = checkSentence(form.get("sentence"));
  if (!sentence.ok) return refuse("sentence");
  const email = checkEmail(form.get("email"));
  if (!email.ok) return refuse("email");
  if (form.get("consent") !== "on") return refuse("consent");

  const ipKey = `pokazi-ljubimca:${ipHash}`;
  const emailKey = `pokazi-ljubimca-email:${emailRateKey(email.email)}`;
  if (
    !(await withinRateLimit(ipKey, HOUR, PHOTOS_PER_IP_PER_HOUR)) ||
    !(await withinRateLimit(emailKey, DAY, PHOTOS_PER_EMAIL_PER_DAY))
  ) {
    return refuse("rate", 429);
  }

  let photo;
  try {
    photo = await processPhoto(Buffer.from(await file.arrayBuffer()));
  } catch {
    return refuse("type", 415);
  }
  try {
    const { no } = await createPetPhoto({
      petName: name.name,
      species,
      living: living === "da",
      sentence: sentence.sentence,
      email: email.email,
      social: form.get("social") === "on",
      newsletter: form.get("newsletter") === "on",
      ipHash,
      photo,
    });
    return answer({ status: "sent", no });
  } catch (error) {
    console.error(error);
    // Kvar je naš, pa pokušaj ne troši ograničenje.
    await Promise.all([releaseRateLimit(ipKey, HOUR), releaseRateLimit(emailKey, DAY)]);
    return refuse("failed", 500);
  }
}
