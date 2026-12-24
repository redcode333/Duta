// The video comes out in the shape of the photo, whatever shape is asked for,
// so the photo is cut to 9:16 on the sender's own device before it leaves.

const TALLEST = 1920;

export function portraitCrop(width: number, height: number) {
  const w = Math.min(width, Math.round((height * 9) / 16));
  const h = Math.min(height, Math.round((width * 16) / 9));
  return { x: Math.round((width - w) / 2), y: Math.round((height - h) / 2), width: w, height: h };
}

export async function toPortrait(file: Blob): Promise<Blob> {
  const image = await createImageBitmap(file, { imageOrientation: "from-image" });
  const from = portraitCrop(image.width, image.height);
  const scale = Math.min(1, TALLEST / from.height);
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(from.width * scale);
  canvas.height = Math.round(from.height * scale);
  canvas.getContext("2d")!.drawImage(image, from.x, from.y, from.width, from.height, 0, 0, canvas.width, canvas.height);
  image.close();
  return new Promise((done, failed) =>
    canvas.toBlob((blob) => (blob ? done(blob) : failed(new Error("the photo could not be read"))), "image/jpeg", 0.92),
  );
}
