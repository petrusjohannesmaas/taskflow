import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

// Paths are built by hand: Vite rewrites `new URL('<asset>', import.meta.url)`
// into an asset URL, which readFileSync can't open.
const here = dirname(fileURLToPath(import.meta.url));
const read = (path: string) => readFileSync(resolve(here, path), 'utf8');

describe.each(['wordmark.svg', 'k.svg'])('%s', (file) => {
  const svg = read(`./${file}`);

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
});

describe('app icon source', () => {
  const svg = read('../../../src-tauri/app-icon.svg');

  it('is a 1024 x 1024 white square with a black K outline', () => {
    expect(svg).toMatch(/viewBox="0 0 1024 1024"/);
    expect(svg).toMatch(/<rect[^>]*width="1024"[^>]*height="1024"[^>]*fill="#ffffff"/);
    expect(svg).toMatch(/<path[^>]*fill="#000000"/);
    expect(svg).not.toMatch(/<text|rx=/);
  });
});
