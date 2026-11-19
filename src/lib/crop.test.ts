import { describe, expect, it } from 'vitest';
import { cropPixels, defaultCrop, moveCrop, zoomCrop } from './crop';

describe('the image cropper', () => {
  it('starts with the centred square that fills the shorter side', () => {
    expect(defaultCrop(800, 600)).toEqual({ x: 0.125, y: 0, size: 1 });
    expect(defaultCrop(600, 800)).toEqual({ x: 0, y: 0.125, size: 1 });
  });

  it('keeps the square inside the image while dragging', () => {
    const start = defaultCrop(800, 600);
    const right = moveCrop(start, 500, 0, 800, 600);
    expect(cropPixels(right, 800, 600)).toEqual({ x: 200, y: 0, size: 600 });

    const up = moveCrop(start, 0, -100, 800, 600);
    expect(cropPixels(up, 800, 600)).toEqual({ x: 100, y: 0, size: 600 });

    const portrait = moveCrop(defaultCrop(600, 800), 0, 500, 600, 800);
    expect(cropPixels(portrait, 600, 800)).toEqual({ x: 0, y: 200, size: 600 });
  });

  it('keeps the square inside the image while zooming', () => {
    const start = defaultCrop(800, 600);
    const smaller = zoomCrop(start, 180, 800, 600);
    expect(cropPixels(smaller, 800, 600)).toEqual({ x: 310, y: 210, size: 180 });

    const tooBig = zoomCrop(start, 10_000, 800, 600);
    expect(cropPixels(tooBig, 800, 600)).toEqual({ x: 100, y: 0, size: 600 });

    const tooSmall = zoomCrop(start, 1, 800, 600);
    expect(cropPixels(tooSmall, 800, 600)).toEqual({ x: 370, y: 270, size: 60 });
  });

  it('refuses to zoom past the image after a corner drag', () => {
    const corner = moveCrop(defaultCrop(800, 600), 500, 500, 800, 600);
    const zoomed = zoomCrop(corner, 300, 800, 600);
    const pixels = cropPixels(zoomed, 800, 600);
    expect(pixels.x + pixels.size).toBeLessThanOrEqual(800);
    expect(pixels.y + pixels.size).toBeLessThanOrEqual(600);
  });
});
