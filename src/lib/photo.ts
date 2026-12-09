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

type DetectorLike = { detect(source: ImageBitmapSource): Promise<{ rawValue: string }[]> };
declare global {
  // Shape Detection API: in Chrome on Android (and macOS), not yet in TypeScript's DOM types.
  var BarcodeDetector: (new (options?: { formats?: string[] }) => DetectorLike) | undefined;
}

/**
 * A product barcode (EAN/UPC) read on the phone itself, where the browser can (Chrome on
 * Android); null elsewhere or when there is none. The model also tries to read the digits.
 */
export async function readBarcode(file: File): Promise<string | null> {
  if (typeof globalThis.BarcodeDetector !== "function") return null;
  try {
    const detector = new globalThis.BarcodeDetector({ formats: ["ean_13", "ean_8", "upc_a", "upc_e"] });
    const bitmap = await createImageBitmap(file);
    const codes = await detector.detect(bitmap);
    bitmap.close();
    return codes.map((c) => c.rawValue).find((v) => /^\d{8,14}$/.test(v)) ?? null;
  } catch {
    return null;
  }
}
