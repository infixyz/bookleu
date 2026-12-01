"use client";

const allowed = ["image/jpeg", "image/png", "image/webp"];
export async function preparePhoto(file: File): Promise<Blob> {
  if (!allowed.includes(file.type) || file.size > 5 * 1024 * 1024) {
    throw new Error("Choose a JPG, PNG or WebP image up to 5 MB.");
  }
  const bitmap = await createImageBitmap(file).catch(() => {
    throw new Error("The uploaded file could not be decoded.");
  });
  try {
    const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Photo processing is unavailable in this browser.");
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    return await new Promise((resolve, reject) => {
      canvas.toBlob(blob => blob?.type === "image/webp" && blob.size <= 5 * 1024 * 1024
        ? resolve(blob) : reject(new Error("The photo could not be optimized. Try a smaller image.")), "image/webp", 0.83);
    });
  } finally { bitmap.close(); }
}
