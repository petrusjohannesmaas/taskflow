import { accentHex, type AccentId } from './accents';
import type { ThemeId } from '../themes';

// The warning red is fixed, so it means the same thing whichever accent is
// chosen. White on this red clears 4.5:1.
export const OVERDUE_RED = '#b91c1c';
// Code blocks are black in both themes.
export const JSON_BACKGROUND = '#000000';

// The page background each theme paints behind a pill, which the weekday pill
// needs because it is an outline rather than a filled pill.
const THEME_BACKGROUND: Record<ThemeId, string> = {
  light: '#fafafb',
  dark: '#1e1e1e',
};

export type Pill = { background: string; foreground: string };

export type Palette = {
  today: Pill;
  tomorrow: Pill;
  weekday: Pill;
  overdue: Pill;
  json: { background: string; key: string; value: string; punctuation: string };
  // Six shades of the accent, from dark to light, for the pie chart.
  pie: string[];
};

type Rgb = { r: number; g: number; b: number };
type Oklch = { l: number; c: number; h: number };

const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));

function hexToRgb(hex: string): Rgb {
  const value = hex.replace('#', '');
  const full = value.length === 3 ? [...value].map((part) => part + part).join('') : value;
  return {
    r: Number.parseInt(full.slice(0, 2), 16) / 255,
    g: Number.parseInt(full.slice(2, 4), 16) / 255,
    b: Number.parseInt(full.slice(4, 6), 16) / 255,
  };
}

function rgbToHex({ r, g, b }: Rgb): string {
  const byte = (value: number) =>
    Math.round(clamp(value, 0, 1) * 255)
      .toString(16)
      .padStart(2, '0');
  return `#${byte(r)}${byte(g)}${byte(b)}`;
}

// WCAG relative luminance, from the sRGB values. The coefficients are the
// standard 0.2126, 0.7152 and 0.0722.
function luminance(hex: string): number {
  const { r, g, b } = hexToRgb(hex);
  const linear = (value: number) => (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
  return 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
}

// The WCAG contrast ratio, from 1:1 to 21:1.
export function contrast(a: string, b: string): number {
  const [lighter, darker] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (lighter + 0.05) / (darker + 0.05);
}

// sRGB to OKLab and back, with Björn Ottosson's matrices. The palette mixes in
// OKLCH so a tint keeps the accent's hue instead of drifting through grey.
function toOklch(hex: string): Oklch {
  const { r, g, b } = hexToRgb(hex);
  const linear = (value: number) => (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
  const [lr, lg, lb] = [linear(r), linear(g), linear(b)];

  const l = Math.cbrt(0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb);
  const m = Math.cbrt(0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb);
  const s = Math.cbrt(0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb);

  const lightness = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  const a = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const bb = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;

  return { l: lightness, c: Math.hypot(a, bb), h: (Math.atan2(bb, a) * 180) / Math.PI };
}

// An OKLCH colour as an sRGB hex. Values outside the sRGB gamut are clipped,
// which is what a browser does with an out-of-range colour too.
function fromOklch({ l, c, h }: Oklch): string {
  const radians = (h * Math.PI) / 180;
  const a = c * Math.cos(radians);
  const b = c * Math.sin(radians);

  const lCube = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const mCube = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const sCube = (l - 0.0894841775 * a - 1.291485548 * b) ** 3;

  const lr = 4.0767416621 * lCube - 3.3077115913 * mCube + 0.2309699292 * sCube;
  const lg = -1.2684380046 * lCube + 2.6097574011 * mCube - 0.3413193965 * sCube;
  const lb = -0.0041960863 * lCube - 0.7034186147 * mCube + 1.707614701 * sCube;

  const encode = (value: number) => {
    const clamped = clamp(value, 0, 1);
    return clamped <= 0.0031308 ? 12.92 * clamped : 1.055 * clamped ** (1 / 2.4) - 0.055;
  };
  return rgbToHex({ r: encode(lr), g: encode(lg), b: encode(lb) });
}

function withLightness(hex: string, lightness: number): string {
  const { c, h } = toOklch(hex);
  return fromOklch({ l: clamp(lightness, 0, 1), c, h });
}

// Moves a colour away from the background until it clears the ratio. It goes
// lighter on a dark background and darker on a light one, so the hue stays as
// close to the accent as the contrast allows.
function ensureContrast(hex: string, background: string, ratio: number): string {
  const step = luminance(background) < 0.5 ? 0.005 : -0.005;
  const { c, h } = toOklch(hex);
  let lightness = toOklch(hex).l;
  for (let attempt = 0; attempt < 200; attempt += 1) {
    const candidate = fromOklch({ l: lightness, c, h });
    if (contrast(candidate, background) >= ratio) return candidate;
    lightness = clamp(lightness + step, 0, 1);
  }
  return fromOklch({ l: step > 0 ? 1 : 0, c, h });
}

// The clearest of white and black, for text on a filled pill. One of the two
// always clears 4.5:1, because the worst case sits at 4.58:1.
function textOn(background: string): string {
  return contrast('#ffffff', background) >= contrast('#000000', background) ? '#ffffff' : '#000000';
}

// A pale tint of the accent, light enough for dark text on top.
function tint(accent: string): string {
  const { l, c, h } = toOklch(accent);
  const pale = fromOklch({ l: Math.max(l, 0.82), c: Math.min(c, 0.08), h });
  return contrast('#111111', pale) >= 4.5 ? pale : fromOklch({ l: 0.9, c: Math.min(c, 0.08), h });
}

// Six shades of the accent, dark to light. The light theme starts darker, so
// the first slices still stand out from a pale page; the dark theme starts
// lighter for the same reason.
function pieShades(accent: string, theme: ThemeId): string[] {
  const { c, h } = toOklch(accent);
  const stops = theme === 'light' ? [0.3, 0.42, 0.54, 0.66, 0.78, 0.9] : [0.38, 0.48, 0.58, 0.68, 0.78, 0.88];
  return stops.map((l) => fromOklch({ l, c: Math.min(c, 0.14), h }));
}

// The accent as text: lightened in the Dark theme and darkened in the Light one
// until it clears the contrast ratio against the page.
function accentText(accent: string, theme: ThemeId): string {
  return ensureContrast(accent, THEME_BACKGROUND[theme], 4.5);
}

// Every colour a screen derives from the chosen accent.
export function paletteFor(accent: AccentId, theme: ThemeId): Palette {
  const base = accentHex(accent);
  const background = THEME_BACKGROUND[theme];
  // The keys clear 5:1 rather than exactly 4.5:1, so the lighter value tint
  // still has room above it.
  const key = ensureContrast(base, JSON_BACKGROUND, 5);
  const value = ensureContrast(withLightness(key, Math.min(0.96, toOklch(key).l + 0.12)), JSON_BACKGROUND, 4.5);

  return {
    today: { background: base, foreground: textOn(base) },
    tomorrow: { background: tint(base), foreground: '#111111' },
    weekday: { background, foreground: accentText(base, theme) },
    overdue: { background: OVERDUE_RED, foreground: '#ffffff' },
    json: {
      background: JSON_BACKGROUND,
      key,
      value,
      punctuation: '#9ca3af',
    },
    pie: pieShades(base, theme),
  };
}
