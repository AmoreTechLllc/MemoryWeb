export const PICTURE_TYPES = "image/jpeg,image/png,image/webp";

/**
 * A chosen picture, made small enough to send and drawn anew, so that where and with what it was taken stays behind.
 * With `square`, its middle. Null when the browser can't open it.
 */
export async function pictureFile(file: Blob, { most, square = false }: { most: number; square?: boolean }): Promise<File | null> {
  try {
    const picture = await createImageBitmap(file, { imageOrientation: "from-image" });
    const [wide, high] = square ? [Math.min(picture.width, picture.height), Math.min(picture.width, picture.height)] : [picture.width, picture.height];
    const scale = Math.min(1, most / Math.max(wide, high));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(wide * scale));
    canvas.height = Math.max(1, Math.round(high * scale));
    const pen = canvas.getContext("2d");
    if (!pen) return null;
    pen.imageSmoothingQuality = "high";
    pen.drawImage(picture, (picture.width - wide) / 2, (picture.height - high) / 2, wide, high, 0, 0, canvas.width, canvas.height);
    picture.close();
    // One that can be see-through stays so: a browser that doesn't write WebP makes it a PNG.
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, file.type === "image/jpeg" ? "image/jpeg" : "image/webp", 0.9));
    return blob && new File([blob], "picture", { type: blob.type });
  } catch {
    return null;
  }
}
