import { beforeEach, describe, expect, it, vi } from 'vitest';
import { mockIPC } from '@tauri-apps/api/mocks';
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
