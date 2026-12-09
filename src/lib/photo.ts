/**
 * A photo from the camera or gallery, shrunk on the phone before upload: longest side
 * MAX_SIDE px, JPEG. A 12 MP photo (~4 MB) becomes ~150–300 KB, which is quicker to send
 * and enough for the model to see the food.
 */
export const MAX_SIDE = 1280;

export async function photoToDataUrl(file: File, maxSide = MAX_SIDE, quality = 0.8): Promise<string> {
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas.toDataURL("image/jpeg", quality);
}
