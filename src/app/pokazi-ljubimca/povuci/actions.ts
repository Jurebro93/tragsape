"use server";

import { updateTag } from "next/cache";
import { GALLERY_TAG } from "@/server/pet-gallery";
import { withdrawPetPhoto } from "@/server/pet-photos";

export type WithdrawState = { status: "idle" | "done" | "posted" | "invalid" | "failed" };

/** Povlačenje tek na klik gumba: skener pošte koji otvori poveznicu ne povlači ništa. */
export async function withdrawPhotoAction(_state: WithdrawState, formData: FormData): Promise<WithdrawState> {
  try {
    const result = await withdrawPetPhoto(String(formData.get("kljuc") ?? ""));
    if (!result) {
      return { status: "invalid" };
    }
    updateTag(GALLERY_TAG);
    return { status: result.posted ? "posted" : "done" };
  } catch (error) {
    console.error(error);
    return { status: "failed" };
  }
}
