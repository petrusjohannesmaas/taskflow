import type { AccentId } from '../../lib/accents';
import { paletteFor } from '../../lib/palette';
import { DEFAULT_THEME, type ThemeId } from '../../themes';
import type { ReportEntry } from './api';
import { minutesBetween } from './format';

// A report entry with its duration worked out from its times.
export type Entry = ReportEntry & { minutes: number };
export type Total = { activity: string; minutes: number };
export type Slice = { activity: string; minutes: number; share: number; startAngle: number; endAngle: number };

const two = (n: number) => String(n).padStart(2, '0');

// The 1st of the month as YYYY-MM-DD, which is where a report window starts.
export function firstOfMonth(now: Date = new Date()): string {
  return `${now.getFullYear()}-${two(now.getMonth() + 1)}-01`;
}

export function withMinutes(entries: ReportEntry[]): Entry[] {
  return entries.map((entry) => ({ ...entry, minutes: minutesBetween(entry.start, entry.end) }));
}

export function totalMinutes(entries: { minutes: number }[]): number {
  return entries.reduce((sum, entry) => sum + entry.minutes, 0);
}

// The time spent on each activity, the largest first and then by name.
export function totalsByActivity(entries: Entry[]): Total[] {
  const sums = new Map<string, number>();
  for (const entry of entries) sums.set(entry.activity, (sums.get(entry.activity) ?? 0) + entry.minutes);
  return [...sums]
    .map(([activity, minutes]) => ({ activity, minutes }))
    .sort((a, b) => b.minutes - a.minutes || a.activity.localeCompare(b.activity));
}

// One slice per activity with time, from 12 o'clock and clockwise. The angles
// are in degrees and add up to 360.
export function pieSlices(totals: Total[]): Slice[] {
  const used = totals.filter((t) => t.minutes > 0);
  const sum = used.reduce((s, t) => s + t.minutes, 0);
  if (sum === 0) return [];
  let angle = 0;
  return used.map((total) => {
    const share = total.minutes / sum;
    const startAngle = angle;
    angle += share * 360;
    return { ...total, share, startAngle, endAngle: angle };
  });
}

export const shareLabel = (share: number) => `${Math.round(share * 100)}%`;

// The accent's six pie colours, starting again after the sixth. The caller
// passes the accent and theme the user chose.
export const colourFor = (index: number, accent: AccentId, theme: ThemeId = DEFAULT_THEME) =>
  paletteFor(accent, theme).pie[index % 6];

const round = (n: number) => Number(n.toFixed(3));

// The SVG path of a slice. One arc can't draw a full circle, so a slice of 360
// degrees is two half circles.
export function arcPath(cx: number, cy: number, r: number, startAngle: number, endAngle: number): string {
  if (endAngle - startAngle >= 360) {
    return `M ${cx} ${cy - r} A ${r} ${r} 0 1 1 ${cx} ${cy + r} A ${r} ${r} 0 1 1 ${cx} ${cy - r} Z`;
  }
  const point = (degrees: number) => {
    const radians = (degrees * Math.PI) / 180;
    return `${round(cx + r * Math.sin(radians))} ${round(cy - r * Math.cos(radians))}`;
  };
  const large = endAngle - startAngle > 180 ? 1 : 0;
  return `M ${cx} ${cy} L ${point(startAngle)} A ${r} ${r} 0 ${large} 1 ${point(endAngle)} Z`;
}

// The JSON the report shows and the Copy button copies.
export function toJson(client: string, from: string, to: string, entries: Entry[]): string {
  return JSON.stringify(
    {
      client,
      from,
      to,
      total_minutes: totalMinutes(entries),
      entries: entries.map(({ date, start, end, minutes, activity, description }) => ({
        date,
        start,
        end,
        minutes,
        activity,
        description,
      })),
    },
    null,
    2,
  );
}

// One part of the highlighted JSON. Joining every token's text gives back the
// exact string, so Copy still uses the plain JSON.
export type JsonToken = { text: string; kind: 'key' | 'string' | 'number' | 'punctuation' | 'space' };

// Splits what JSON.stringify writes into keys, string and number values, and
// punctuation. It only has to understand that output, not a general JSON file.
export function highlightJson(text: string): JsonToken[] {
  const tokens: JsonToken[] = [];
  const punctuation = new Set(['{', '}', '[', ']', ':', ',']);
  let index = 0;

  while (index < text.length) {
    const char = text[index];

    if (char === '"') {
      let end = index + 1;
      while (end < text.length) {
        if (text[end] === '\\') {
          end += 2;
          continue;
        }
        end += 1;
        if (text[end - 1] === '"') break;
      }
      const value = text.slice(index, end);
      // A key is a string followed by optional spaces and a colon.
      tokens.push({ text: value, kind: /^\s*:/.test(text.slice(end)) ? 'key' : 'string' });
      index = end;
      continue;
    }

    if (punctuation.has(char)) {
      tokens.push({ text: char, kind: 'punctuation' });
      index += 1;
      continue;
    }

    if (/\s/.test(char)) {
      let end = index + 1;
      while (end < text.length && /\s/.test(text[end])) end += 1;
      tokens.push({ text: text.slice(index, end), kind: 'space' });
      index = end;
      continue;
    }

    const number = text.slice(index).match(/^-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?/);
    if (number) {
      tokens.push({ text: number[0], kind: 'number' });
      index += number[0].length;
      continue;
    }

    // true, false and null, which this report never writes but JSON may hold.
    const word = text.slice(index).match(/^[a-z]+/);
    if (word) {
      tokens.push({ text: word[0], kind: 'string' });
      index += word[0].length;
      continue;
    }

    tokens.push({ text: char, kind: 'punctuation' });
    index += 1;
  }

  return tokens;
}

// A field with a comma, a quote or a line break is quoted, and its quotes are doubled.
const csvField = (value: string | number) => {
  const text = String(value);
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
};

// The CSV the Save CSV button writes, with the same rows as the table.
export function toCsv(entries: Entry[]): string {
  const rows = entries.map((e) => [e.date, e.start, e.end, e.minutes, e.activity, e.description].map(csvField).join(','));
  return ['Date,Start,End,Minutes,Activity,Description', ...rows].join('\n') + '\n';
}
