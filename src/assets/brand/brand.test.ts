import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

// Paths are built by hand: Vite rewrites `new URL('<asset>', import.meta.url)`
// into an asset URL, which readFileSync can't open.
const here = dirname(fileURLToPath(import.meta.url));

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

describe('the icon set', () => {
  it('has the sizes the launcher and the taskbar ask for', () => {
    expect(existsSync(icon('32x32.png'))).toBe(true);
    expect(existsSync(icon('128x128.png'))).toBe(true);
  });

  it('has a 512 x 512 source icon', () => {
    expect(iconSize('icon.png')).toEqual({ width: 512, height: 512 });
  });
});