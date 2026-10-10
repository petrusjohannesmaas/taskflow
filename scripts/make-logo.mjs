// Turns the Chomsky font into the logo outlines the app ships, so the app never
// bundles the font itself. Run once with `npm run make:logo`; the outputs are
// committed.
//
//   src/assets/brand/wordmark.svg   "Knipmes", filled with currentColor
//   src/assets/brand/k.svg          "K", filled with currentColor
//   src-tauri/app-icon.svg          a black K on a white 1024 x 1024 square
//
// Usage: node scripts/make-logo.mjs [path/to/chomsky.zip]

import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { unzipSync } from 'fflate';
import opentype from 'opentype.js';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const zipPath = resolve(process.argv[2] ?? `${root}/references/chomsky.zip`);

// opentype.js reads OTF but not WOFF2.
const files = unzipSync(readFileSync(zipPath), { filter: (f) => f.name.endsWith('Chomsky.otf') });
const otf = Object.values(files)[0];
if (!otf) throw new Error(`No Chomsky.otf in ${zipPath}`);
const font = opentype.parse(otf.buffer.slice(otf.byteOffset, otf.byteOffset + otf.byteLength));

const SIZE = 200;
const round = (n) => Math.round(n * 100) / 100;

// Writes SVG path data from opentype.js commands, which are already in SVG
// (y-down) coordinates. Path.toPathData is not used: its rounding turns values
// such as 29.000000000000004 into NaN.
function pathData(commands) {
  const n = (v) => String(round(v));
  return commands
    .map((c) => {
      switch (c.type) {
        case 'M':
        case 'L':
          return `${c.type}${n(c.x)} ${n(c.y)}`;
        case 'C':
          return `C${[c.x1, c.y1, c.x2, c.y2, c.x, c.y].map(n).join(' ')}`;
        case 'Q':
          return `Q${[c.x1, c.y1, c.x, c.y].map(n).join(' ')}`;
        default:
          return 'Z';
      }
    })
    .join('');
}

// Lays the text out at the baseline and returns its path data and tight bounds.
function outline(text, size = SIZE, x = 0, y = 0) {
  const path = font.getPath(text, x, y, size);
  return { d: pathData(path.commands), box: path.getBoundingBox() };
}

function themedSvg(text) {
  const { d, box } = outline(text);
  const pad = 2;
  const viewBox = [box.x1 - pad, box.y1 - pad, box.x2 - box.x1 + pad * 2, box.y2 - box.y1 + pad * 2].map(round);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox.join(' ')}" role="img" aria-label="${text}">
  <path fill="currentColor" d="${d}"/>
</svg>
`;
}

// Scales the K to 70% of the icon's height and centres it.
function appIconSvg() {
  const ICON = 1024;
  const { box } = outline('K');
  const scale = (ICON * 0.7) / (box.y2 - box.y1);
  const width = (box.x2 - box.x1) * scale;
  const height = (box.y2 - box.y1) * scale;
  const x = (ICON - width) / 2 - box.x1 * scale;
  const y = (ICON - height) / 2 - box.y1 * scale;
  const { d } = outline('K', SIZE * scale, x, y);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${ICON} ${ICON}">
  <rect width="${ICON}" height="${ICON}" fill="#ffffff"/>
  <path fill="#000000" d="${d}"/>
</svg>
`;
}

mkdirSync(`${root}/src/assets/brand`, { recursive: true });
writeFileSync(`${root}/src/assets/brand/wordmark.svg`, themedSvg('Knipmes'));
writeFileSync(`${root}/src/assets/brand/k.svg`, themedSvg('K'));
writeFileSync(`${root}/src-tauri/app-icon.svg`, appIconSvg());
console.log('Wrote wordmark.svg, k.svg and app-icon.svg');
