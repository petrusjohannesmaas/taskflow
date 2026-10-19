// Turns the MADE Outer Sans fonts into the wordmark outlines the app ships, so
// the app never bundles the font itself. Run once with `npm run make:logo`; the
// output is committed.
//
//   src/assets/brand/wordmark.svg   "Taskflow", with "Task" in Bold and "flow"
//                                   in Outline Black, filled with currentColor
//
// The app icon is not made here. `npm run tauri icon references/logo.png`
// generates `src-tauri/icons/` from the owner's logo file.
//
// Usage: node scripts/make-logo.mjs [path/to/made_outer_sans.zip]

import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { unzipSync } from 'fflate';
import opentype from 'opentype.js';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const zipPath = resolve(process.argv[2] ?? `${root}/references/made_outer_sans.zip`);

// The two weights the wordmark is set in, named in full because the zip also
// holds "MADE Outer Sans Outline Bold PERSONAL USE.otf": a filter of "Bold"
// alone would match two files and the wordmark would come out wrong.
const BOLD = 'MADE Outer Sans Bold PERSONAL USE.otf';
const OUTLINE_BLACK = 'MADE Outer Sans Outline Black PERSONAL USE.otf';

function loadFont(name) {
  // opentype.js reads OTF but not WOFF2.
  const files = unzipSync(readFileSync(zipPath), { filter: (f) => f.name === name });
  const otf = Object.values(files)[0];
  if (!otf) throw new Error(`No ${name} in ${zipPath}`);
  return opentype.parse(otf.buffer.slice(otf.byteOffset, otf.byteOffset + otf.byteLength));
}

const bold = loadFont(BOLD);
const outlineBlack = loadFont(OUTLINE_BLACK);

const SIZE = 200;
// The gap between the two words, as a share of the font size. The fonts carry
// their own side bearings, which on their own leave about 3 units between the
// k and the f, and two weights read better with a little air.
const GAP = 0.08;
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

// Lays one word out on the baseline and returns its path data and tight bounds.
function outline(font, text, size = SIZE, x = 0, y = 0) {
  const path = font.getPath(text, x, y, size);
  return { d: pathData(path.commands), box: path.getBoundingBox() };
}

// Both fonts share a cap height of 700 per 1000 units, so the two words sit on
// one baseline at one size and need no scaling. Each becomes its own path,
// because each is outlines of a different weight.
function wordmarkSvg(words) {
  const parts = words.map(({ font, text, x }) => outline(font, text, SIZE, x, 0));
  const bounds = {
    x1: Math.min(...parts.map((p) => p.box.x1)),
    y1: Math.min(...parts.map((p) => p.box.y1)),
    x2: Math.max(...parts.map((p) => p.box.x2)),
    y2: Math.max(...parts.map((p) => p.box.y2)),
  };
  const pad = 2;
  const viewBox = [bounds.x1 - pad, bounds.y1 - pad, bounds.x2 - bounds.x1 + pad * 2, bounds.y2 - bounds.y1 + pad * 2].map(round);
  const paths = parts.map((p) => `  <path fill="currentColor" d="${p.d}"/>`).join('\n');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox.join(' ')}" role="img" aria-label="Taskflow">
${paths}
</svg>
`;
}

mkdirSync(`${root}/src/assets/brand`, { recursive: true });
writeFileSync(
  `${root}/src/assets/brand/wordmark.svg`,
  wordmarkSvg([
    { font: bold, text: 'Task', x: 0 },
    { font: outlineBlack, text: 'flow', x: bold.getAdvanceWidth('Task', SIZE) + SIZE * GAP },
  ]),
);
console.log('Wrote wordmark.svg');