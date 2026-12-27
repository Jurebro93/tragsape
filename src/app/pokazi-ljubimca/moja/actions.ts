"use server";

import { updateTag } from "next/cache";
import { GALLERY_TAG, hideOwnComment, publishToGallery } from "@/server/pet-gallery";

/** `consent`: kvačica nije označena; `hidden`: fotografija je primljena, ali prvo čeka pregled. */
export type PublishState = { status: "idle" | "consent" | "visible" | "hidden" | "invalid" | "failed" };

/** Objava u galeriji ključem iz e-maila, za fotografiju čiji je vlasnik dosad dopustio samo društvene mreže. */
export async function publishOwnPhotoAction(_state: PublishState, formData: FormData): Promise<PublishState> {
  if (formData.get("consent") !== "on") {
    return { status: "consent" };
  }
  try {
    const result = await publishToGallery(String(formData.get("kljuc") ?? ""));
    if (!result) {
      return { status: "invalid" };
    }
    updateTag(GALLERY_TAG);
    return { status: result.status };
  } catch (error) {
    console.error(error);
    return { status: "failed" };
  }
}

export type HideState = { status: "idle" | "done" | "failed" };

export async function hideCommentAction(_state: HideState, formData: FormData): Promise<HideState> {
  try {
    if (!(await hideOwnComment(String(formData.get("kljuc") ?? ""), String(formData.get("komentar") ?? "")))) {
      return { status: "failed" };
    }
    updateTag(GALLERY_TAG);
    return { status: "done" };
  } catch (error) {
    console.error(error);
    return { status: "failed" };
  }
}
