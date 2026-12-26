const MAX_EDGE = 2000;
/** Ista granica kao na poslužitelju (`MAX_UPLOAD_BYTES`): preveliko se ne šalje uzalud preko mobilne mreže. */
export const MAX_PHOTO_BYTES = 12 * 1024 * 1024;

/**
 * Smanjuje fotografiju u pregledniku prije slanja: brže učitavanje na mobilnoj mreži.
 * Ako preglednik ne može pročitati sliku, šalje se izvornik i odlučuje poslužitelj.
 */
export async function downscalePhoto(file: File): Promise<Blob> {
  try {
    const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
    const scale = Math.min(1, MAX_EDGE / Math.max(bitmap.width, bitmap.height));
    if (scale === 1 && file.size < 1_500_000 && file.type === "image/jpeg") {
      bitmap.close();
      return file;
    }
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    const context = canvas.getContext("2d");
    if (context) {
      // JPEG nema prozirnost: bez podloge bi prozirni dijelovi (izrezan ljubimac) postali crni.
      context.fillStyle = "white";
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    }
    bitmap.close();
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.88));
    return blob ?? file;
  } catch {
    return file;
  }
}
