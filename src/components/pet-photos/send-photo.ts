import type { PetPhotoResponse } from "@/lib/pet-photos";
import { readPhotoResponse } from "./form-logic";

/** Smanjena fotografija prođe i sporom mrežom; nakon ovoga veza je vjerojatno pukla. */
const TIMEOUT_MS = 120_000;

/** Šalje obrazac. XMLHttpRequest umjesto `fetch`, jer samo on javlja koliko je fotografije već otišlo. */
export function sendPetPhoto(body: FormData, onProgress: (percent: number) => void): Promise<PetPhotoResponse> {
  return new Promise((resolve) => {
    const request = new XMLHttpRequest();
    const fail = () => resolve({ error: "failed" });
    request.open("POST", "/api/pokazi-ljubimca");
    request.responseType = "json";
    request.timeout = TIMEOUT_MS;
    request.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress(Math.round((event.loaded / event.total) * 100));
    };
    request.onload = () => resolve(readPhotoResponse(request.response));
    request.onerror = fail;
    request.ontimeout = fail;
    request.onabort = fail;
    request.send(body);
  });
}
