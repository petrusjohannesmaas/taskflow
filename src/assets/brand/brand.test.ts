import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

// Paths are built by hand: Vite rewrites `new URL('<asset>', import.meta.url)`
// into an asset URL, which readFileSync can't open.
const here = dirname(fileURLToPath(import.meta.url));
const read = (path: string) => readFileSync(resolve(here, path), 'utf8');

// The committed icon set, which `npm run tauri icon references/logo.png`
// generates from the owner's logo file.
const icon = (name: string) => resolve(here, '../../../src-tauri/icons', name);

// A PNG keeps its width and height in the IHDR chunk, as two big-endian 32-bit
// numbers at bytes 16 and 20, so no image library is needed to read them.
const pngSize = (path: string) => {
  const header = readFileSync(path).subarray(0, 24);
  return { width: header.readUInt32BE(16), height: header.readUInt32BE(20) };
};
const iconSize = (name: string) => pngSize(icon(name));

describe('wordmark.svg', () => {
  const svg = read('./wordmark.svg');

  it('has a viewBox and path data', () => {
    expect(svg).toMatch(/<svg[^>]*viewBox="[\d.\s-]+"/);
    expect(svg).toMatch(/<path[^>]*\sd="M[^"]+"/);
  });

  it('is outlines only, with no text or font', () => {
    expect(svg).not.toMatch(/<text/);
    expect(svg).not.toMatch(/font-family|@font-face/);
  });

  it('fills with currentColor so it follows the theme', () => {
    expect(svg).toMatch(/fill="currentColor"/);
  });

  it('is labelled Taskflow', () => {
    expect(svg).toMatch(/aria-label="Taskflow"/);
  });

  it('draws the two words as one path each, because they are two weights', () => {
    expect(svg.match(/<path /g)).toHaveLength(2);
  });
});

describe('the header mark', () => {
  it('is a 64 x 64 copy of the logo', () => {
    expect(pngSize(resolve(here, './mark.png'))).toEqual({ width: 64, height: 64 });
  });
});

describe('the icon set', () => {
  it('has the sizes the launcher and the taskbar ask for', () => {
    expect(existsSync(icon('32x32.png'))).toBe(true);
    expect(existsSync(icon('128x128.png'))).toBe(true);
  });

  it('has a 512 x 512 source icon', () => {
    expect(iconSize('icon.png')).toEqual({ width: 512, height: 512 });
  });
});