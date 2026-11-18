import { beforeEach, describe, expect, it, vi } from 'vitest';
import { mockIPC } from '@tauri-apps/api/mocks';
import { fakeStore } from '../test/fake-store';
import { paletteFor } from './palette';

// Fresh modules per test, so each test gets its own LazyStore.
let settings: typeof import('./settings.svelte').settings;

const root = document.documentElement;
const accentVar = () => root.style.getPropertyValue('--accent-bg');
const styleVar = (name: string) => root.style.getPropertyValue(name);

beforeEach(async () => {
  vi.resetModules();
  ({ settings } = await import('./settings.svelte'));
  root.removeAttribute('data-theme');
  for (const name of [
    '--accent-bg',
    '--primary-foreground',
    '--pill-today-bg',
    '--pill-today-fg',
    '--pill-tomorrow-bg',
    '--pill-tomorrow-fg',
    '--pill-weekday-bg',
    '--pill-weekday-fg',
    '--pill-overdue-bg',
    '--pill-overdue-fg',
    '--json-key',
    '--json-value',
    '--json-punctuation',
    ...Array.from({ length: 6 }, (_, index) => `--pie-${index + 1}`),
  ]) {
    root.style.removeProperty(name);
  }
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

  it('writes the palette colours for the saved accent and theme', async () => {
    fakeStore({ theme: 'dark', accent: 'purple' });
    await settings.load();

    const palette = paletteFor('purple', 'dark');
    expect(styleVar('--pill-today-bg')).toBe(palette.today.background);
    expect(styleVar('--pill-today-fg')).toBe(palette.today.foreground);
    expect(styleVar('--pill-tomorrow-bg')).toBe(palette.tomorrow.background);
    expect(styleVar('--pill-weekday-fg')).toBe(palette.weekday.foreground);
    expect(styleVar('--pill-overdue-bg')).toBe('#b91c1c');
    expect(styleVar('--json-key')).toBe(palette.json.key);
    expect(styleVar('--json-value')).toBe(palette.json.value);
    expect(styleVar('--json-punctuation')).toBe(palette.json.punctuation);
    expect(styleVar('--pie-1')).toBe('');
  });

  it('rewrites the palette when the theme changes', async () => {
    fakeStore({ theme: 'dark', accent: 'blue' });
    await settings.load();
    const dark = paletteFor('blue', 'dark');

    await settings.setTheme('light');

    expect(styleVar('--pill-weekday-bg')).toBe('#fafafb');
    expect(styleVar('--pill-weekday-fg')).not.toBe(dark.weekday.foreground);
    expect(styleVar('--primary-foreground')).toBe(paletteFor('blue', 'light').today.foreground);
  });

  it('falls back to Dark and Blue for unknown saved values', async () => {
    fakeStore({ theme: 'sepia', accent: 'mauve' });
    await settings.load();

    expect(settings.theme).toBe('dark');
    expect(settings.accent).toBe('blue');
  });

  // A settings file written before the removed modules is left alone, with keys
  // nothing reads any more. Loading reads only the theme and the accent.
  it('ignores a leftover key nothing reads any more', async () => {
    fakeStore({ theme: 'light', accent: 'teal', vaultPath: '/home/me/Passwords.kdbx' });
    await settings.load();

    expect(settings.theme).toBe('light');
    expect(settings.accent).toBe('teal');
    expect(root.dataset.theme).toBe('light');
    expect(accentVar()).toBe('#2190a4');
  });

  it('switches the theme immediately and saves it', async () => {
    const store = fakeStore();
    await settings.load();

    const saved = settings.setTheme('light');
    expect(root.dataset.theme).toBe('light');

    await saved;
    expect(store.saves.at(-1)).toEqual({
      theme: 'light',
      accent: 'blue',
      profile: { name: '', subtitle: '', photo: false },
    });
  });

  it('switches the accent immediately and saves it', async () => {
    const store = fakeStore();
    await settings.load();

    const saved = settings.setAccent('purple');
    expect(accentVar()).toBe('#9141ac');

    await saved;
    expect(store.saves.at(-1)).toEqual({
      theme: 'dark',
      accent: 'purple',
      profile: { name: '', subtitle: '', photo: false },
    });
  });

  it('saves quick changes in order, so the last save holds both', async () => {
    const store = fakeStore();
    await settings.load();

    const first = settings.setTheme('light');
    const second = settings.setAccent('teal');
    await Promise.all([first, second]);

    expect(store.saves).toEqual([
      { theme: 'light', accent: 'blue', profile: { name: '', subtitle: '', photo: false } },
      { theme: 'light', accent: 'teal', profile: { name: '', subtitle: '', photo: false } },
    ]);
  });

  it('saves the profile and reads it back', async () => {
    const store = fakeStore();
    await settings.load();

    await settings.setProfile({ name: 'Sam', subtitle: 'Writer', photo: false });
    expect(store.saves.at(-1)).toEqual({
      theme: 'dark',
      accent: 'blue',
      profile: { name: 'Sam', subtitle: 'Writer', photo: false },
    });

    // A fresh module reads what the store kept, as the app does at startup.
    vi.resetModules();
    ({ settings } = await import('./settings.svelte'));
    await settings.load();
    expect(settings.profile).toEqual({ name: 'Sam', subtitle: 'Writer', photo: false });
  });

  it('reads and writes settings.json', async () => {
    const store = fakeStore();
    await settings.load();
    await settings.setTheme('light');

    expect(store.paths).toEqual(['settings.json']);
  });

  it('reports a failed save instead of swallowing it', async () => {
    mockIPC((cmd) => {
      if (cmd === 'plugin:store|load') return 1;
      if (cmd === 'plugin:store|get') return [null, false];
      if (cmd === 'plugin:store|save') throw new Error('disk full');
      return null;
    });
    await settings.load();

    // The change still applies, and the failure reaches the caller, which
    // logs it rather than losing it.
    const saving = settings.setTheme('light');
    expect(settings.theme).toBe('light');
    await expect(saving).rejects.toThrow('disk full');
  });

  it('keeps saving after a failure, and reports the failure', async () => {
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
    let failNext = true;
    mockIPC((cmd) => {
      if (cmd === 'plugin:store|load') return 1;
      if (cmd === 'plugin:store|get') return [null, false];
      if (cmd === 'plugin:store|save') {
        if (failNext) {
          failNext = false;
          throw new Error('disk full');
        }
        return null;
      }
      return null;
    });
    await settings.load();

    const first = settings.setTheme('light').catch(() => {});
    const second = settings.setAccent('teal');
    await Promise.all([first, second]);

    // The failure is logged, and the queued save after it still runs.
    expect(errors).toHaveBeenCalledWith('Could not save settings', expect.any(Error));
    expect(settings.accent).toBe('teal');
  });
});
