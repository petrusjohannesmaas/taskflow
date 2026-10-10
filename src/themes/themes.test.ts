import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { DEFAULT_THEME, themes } from './index';

// Vitest empties CSS imports, even with ?raw, so read the files from disk.
const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');
const lightCss = read('./light.css');
const darkCss = read('./dark.css');
const appCss = read('../app.css');

function variableNames(css: string): string[] {
  return [...css.matchAll(/(--[a-z0-9-]+)\s*:/g)].map((m) => m[1]).sort();
}

describe('themes', () => {
  it('lists Light and Dark, with Dark as the default', () => {
    expect(themes.map(({ id, name }) => [id, name])).toEqual([
      ['light', 'Light'],
      ['dark', 'Dark'],
    ]);
    expect(DEFAULT_THEME).toBe('dark');
  });

  it('scopes each theme file to its own data-theme value', () => {
    expect(lightCss).toContain(':root[data-theme="light"]');
    expect(darkCss).toContain(':root[data-theme="dark"]');
  });

  it('sets the same colour variables in every theme', () => {
    expect(variableNames(lightCss)).toEqual(variableNames(darkCss));
  });

  it('sets the libadwaita colours the shell uses', () => {
    const names = variableNames(darkCss);
    for (const name of [
      '--window-bg-color',
      '--window-fg-color',
      '--view-bg-color',
      '--view-fg-color',
      '--sidebar-bg-color',
      '--sidebar-fg-color',
      '--sidebar-border-color',
      '--card-bg-color',
      '--card-fg-color',
      '--headerbar-bg-color',
      '--headerbar-fg-color',
      '--popover-bg-color',
      '--popover-fg-color',
      '--accent-color',
    ]) {
      expect(names).toContain(name);
    }
  });

  it('uses the libadwaita 1.7 window colours', () => {
    expect(lightCss).toMatch(/--window-bg-color:\s*#fafafb/);
    expect(darkCss).toMatch(/--window-bg-color:\s*#222226/);
  });

  it('derives the accent text colour from the accent background, as libadwaita does', () => {
    expect(lightCss).toMatch(/--accent-color:\s*oklab\(from var\(--accent-bg-color\) min\(l, 0\.5\) a b\)/);
    expect(darkCss).toMatch(/--accent-color:\s*oklab\(from var\(--accent-bg-color\) max\(l, 0\.85\) a b\)/);
  });
});

describe('accent styles', () => {
  it('draws focus rings in the accent the user picked', () => {
    // --accent-color is the lightness-clamped variant, which every accent is
    // clamped away from. The ring has to use --accent-bg-color to match.
    expect(appCss).toMatch(/:focus-visible\s*{[^}]*outline:[^;}]*var\(--accent-bg-color\)/);
    expect(appCss).not.toMatch(/:focus-visible\s*{[^}]*outline:[^;}]*var\(--accent-color\)/);
  });

  it('gives primary buttons an accent background', () => {
    expect(appCss).toMatch(/\.btn-primary\s*{[^}]*background-color:\s*var\(--accent-bg-color\)/);
  });
});
