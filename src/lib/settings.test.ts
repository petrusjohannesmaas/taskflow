import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeStore } from '../test/fake-store';

// Fresh modules per test, so each test gets its own LazyStore.
let settings: typeof import('./settings.svelte').settings;

const root = document.documentElement;
const accentVar = () => root.style.getPropertyValue('--accent-bg-color');

beforeEach(async () => {
  vi.resetModules();
  ({ settings } = await import('./settings.svelte'));
  root.removeAttribute('data-theme');
  root.style.removeProperty('--accent-bg-color');
});

describe('settings', () => {
  it('starts in Dark with the Blue accent when nothing is saved', async () => {
    fakeStore();
    await settings.load();

    expect(settings.theme).toBe('dark');
    expect(settings.accent).toBe('blue');
    expect(root.dataset.theme).toBe('dark');
    expect(accentVar()).toBe('#3584e4');
  });

  it('applies the saved theme and accent', async () => {
    fakeStore({ theme: 'light', accent: 'green' });
    await settings.load();

    expect(settings.theme).toBe('light');
    expect(settings.accent).toBe('green');
    expect(root.dataset.theme).toBe('light');
    expect(accentVar()).toBe('#3a944a');
  });

  it('falls back to Dark and Blue for unknown saved values', async () => {
    fakeStore({ theme: 'sepia', accent: 'mauve' });
    await settings.load();

    expect(settings.theme).toBe('dark');
    expect(settings.accent).toBe('blue');
  });

  it('switches the theme immediately and saves it', async () => {
    const store = fakeStore();
    await settings.load();

    const saved = settings.setTheme('light');
    expect(root.dataset.theme).toBe('light');

    await saved;
    expect(store.saves.at(-1)).toEqual({ theme: 'light', accent: 'blue' });
  });

  it('switches the accent immediately and saves it', async () => {
    const store = fakeStore();
    await settings.load();

    const saved = settings.setAccent('purple');
    expect(accentVar()).toBe('#9141ac');

    await saved;
    expect(store.saves.at(-1)).toEqual({ theme: 'dark', accent: 'purple' });
  });

  it('saves quick changes in order, so the last save holds both', async () => {
    const store = fakeStore();
    await settings.load();

    const first = settings.setTheme('light');
    const second = settings.setAccent('teal');
    await Promise.all([first, second]);

    expect(store.saves).toEqual([
      { theme: 'light', accent: 'blue' },
      { theme: 'light', accent: 'teal' },
    ]);
  });

  it('reads and writes settings.json', async () => {
    const store = fakeStore();
    await settings.load();
    await settings.setTheme('light');

    expect(store.paths).toEqual(['settings.json']);
  });
});
