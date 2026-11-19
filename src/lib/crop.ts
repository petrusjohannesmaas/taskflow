// The square crop that the profile picture tool drags and zooms. It is stored
// as fractions: x and y of the width and height, size of the shorter side.

export type Crop = { x: number; y: number; size: number };

export type CropPixels = { x: number; y: number; size: number };

/** The smallest crop, as a share of the shorter side. */
export const MIN_CROP_SHARE = 0.1;

function clamp(value: number, low: number, high: number): number {
  return Math.min(Math.max(value, low), high);
}

/** The centred square that fills the shorter side. */
export function defaultCrop(width: number, height: number): Crop {
  const short = Math.min(width, height);
  return { x: (width - short) / 2 / width, y: (height - short) / 2 / height, size: 1 };
}

/** The crop in display pixels, kept inside the image. */
export function cropPixels(crop: Crop, width: number, height: number): CropPixels {
  const short = Math.min(width, height);
  const size = clamp(crop.size, MIN_CROP_SHARE, 1) * short;
  return {
    x: clamp(crop.x * width, 0, width - size),
    y: clamp(crop.y * height, 0, height - size),
    size,
  };
}

/** Turns display pixels back into the stored fractions. */
export function cropFromPixels(x: number, y: number, size: number, width: number, height: number): Crop {
  const short = Math.min(width, height);
  const side = clamp(size, short * MIN_CROP_SHARE, short);
  return {
    x: clamp(x, 0, width - side) / width,
    y: clamp(y, 0, height - side) / height,
    size: side / short,
  };
}

/** Moves the square by a drag, without letting it leave the image. */
export function moveCrop(crop: Crop, dx: number, dy: number, width: number, height: number): Crop {
  const pixels = cropPixels(crop, width, height);
  return cropFromPixels(pixels.x + dx, pixels.y + dy, pixels.size, width, height);
}

/** Zooms around the square's centre, or another anchor inside it. */
export function zoomCrop(
  crop: Crop,
  size: number,
  width: number,
  height: number,
  anchor: { x: number; y: number } = { x: 0.5, y: 0.5 },
): Crop {
  const pixels = cropPixels(crop, width, height);
  const centreX = pixels.x + pixels.size * anchor.x;
  const centreY = pixels.y + pixels.size * anchor.y;
  const side = clamp(size, Math.min(width, height) * MIN_CROP_SHARE, Math.min(width, height));
  return cropFromPixels(centreX - side * anchor.x, centreY - side * anchor.y, side, width, height);
}
