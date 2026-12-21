"use client";

const MAX_BYTES = 3_000_000; // keep in sync with preferences_bg_image_size

/**
 * Re-encodes an uploaded image in the browser so avatars and backgrounds stay
 * small enough to live in Postgres (a few hundred KB instead of 8 MB).
 */
export async function resizeImageFile(file: File, maxEdge: number, quality = 0.86): Promise<string> {
  if (!file.type.startsWith("image/")) {
    throw new Error("That file is not an image.");
  }
  if (file.size > 12_000_000) {
    throw new Error("That image is larger than 12 MB — please pick a smaller one.");
  }

  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, maxEdge / Math.max(bitmap.width, bitmap.height));
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Your browser could not process that image.");
  context.imageSmoothingQuality = "high";
  context.drawImage(bitmap, 0, 0, width, height);
  bitmap.close?.();

  let qualityLevel = quality;
  let dataUrl = canvas.toDataURL("image/jpeg", qualityLevel);
  while (dataUrl.length > MAX_BYTES && qualityLevel > 0.4) {
    qualityLevel -= 0.12;
    dataUrl = canvas.toDataURL("image/jpeg", qualityLevel);
  }
  if (dataUrl.length > MAX_BYTES) {
    throw new Error("That image is too detailed — please choose a smaller file.");
  }
  return dataUrl;
}
