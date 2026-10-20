import { describe, expect, it } from 'vitest';
import { accents } from './accents';
import { themes } from '../themes';
import { contrast, OVERDUE_RED, paletteFor } from './palette';

const AA = 4.5;

describe('paletteFor', () => {
  it('keeps every pill readable in both themes with all nine accents', () => {
    for (const accent of accents) {
      for (const theme of themes) {
        const palette = paletteFor(accent.id, theme.id);
        const where = `${accent.id}, ${theme.id}`;
        expect(contrast(palette.today.foreground, palette.today.background), `Today ${where}`).toBeGreaterThanOrEqual(AA);
        expect(contrast(palette.tomorrow.foreground, palette.tomorrow.background), `Tomorrow ${where}`).toBeGreaterThanOrEqual(AA);
        expect(contrast(palette.weekday.foreground, palette.weekday.background), `Weekday ${where}`).toBeGreaterThanOrEqual(AA);
        expect(contrast(palette.overdue.foreground, palette.overdue.background), `Overdue ${where}`).toBeGreaterThanOrEqual(AA);
      }
    }
  });

  it('keeps the JSON text readable on its black block in both themes', () => {
    for (const accent of accents) {
      for (const theme of themes) {
        const { json } = paletteFor(accent.id, theme.id);
        expect(json.background).toBe('#000000');
        for (const colour of [json.key, json.value, json.punctuation]) {
          expect(contrast(colour, json.background)).toBeGreaterThanOrEqual(AA);
        }
      }
    }
  });

  it('uses the accent for Today and a tint of it for Tomorrow', () => {
    const palette = paletteFor('blue', 'dark');

    expect(palette.today.background.toLowerCase()).toBe('#3584e4');
    expect(palette.tomorrow.background).not.toBe(palette.today.background);
    expect(palette.tomorrow.background).not.toBe(palette.weekday.foreground);
  });

  it('draws the weekday pill in an outline of the accent on the theme background', () => {
    expect(paletteFor('blue', 'dark').weekday.background).toBe('#1e1e1e');
    expect(paletteFor('blue', 'light').weekday.background).toBe('#fafafb');
  });

  it('keeps the Overdue red the same for every accent and theme', () => {
    for (const accent of accents) {
      for (const theme of themes) {
        expect(paletteFor(accent.id, theme.id).overdue).toEqual({ background: OVERDUE_RED, foreground: '#ffffff' });
      }
    }
  });

  it('gives six distinct pie colours from dark to light', () => {
    for (const accent of accents) {
      for (const theme of themes) {
        const pie = paletteFor(accent.id, theme.id).pie;
        expect(pie).toHaveLength(6);
        expect(new Set(pie.map((colour) => colour.toLowerCase())).size).toBe(6);
      }
    }
  });

  it('changes the pill, JSON and pie colours with the accent', () => {
    const blue = paletteFor('blue', 'dark');
    const red = paletteFor('red', 'dark');

    expect(blue.today.background).not.toBe(red.today.background);
    expect(blue.json.key).not.toBe(red.json.key);
    expect(blue.pie).not.toEqual(red.pie);
  });
});

describe('contrast', () => {
  it('measures black on white at 21:1 and a colour against itself at 1:1', () => {
    expect(contrast('#000000', '#ffffff')).toBeCloseTo(21, 1);
    expect(contrast('#3584e4', '#3584e4')).toBeCloseTo(1, 5);
  });
});
