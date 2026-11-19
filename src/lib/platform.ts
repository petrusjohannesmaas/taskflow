import { invoke } from '@tauri-apps/api/core';
import { open } from '@tauri-apps/plugin-dialog';
import { LazyStore } from '@tauri-apps/plugin-store';
import type { Profile } from './profile';

// End-to-end builds keep their own settings file, so test runs never touch the
// user's settings.
const store = new LazyStore(import.meta.env.VITE_E2E ? 'settings.e2e.json' : 'settings.json', {
  autoSave: false,
});

export type SavedSettings = { theme?: unknown; accent?: unknown; profile?: unknown };

export async function loadSettings(): Promise<SavedSettings> {
  const [theme, accent, profile] = await Promise.all([store.get('theme'), store.get('accent'), store.get('profile')]);
  return { theme, accent, profile };
}

export async function saveSettings(values: { theme: string; accent: string; profile: Profile }): Promise<void> {
  await store.set('theme', values.theme);
  await store.set('accent', values.accent);
  await store.set('profile', values.profile);
  await store.save();
}

// Calls a backend command. A module's api.ts uses this to give each command a
// typed function, so this file stays the only one that imports Tauri.
export async function call<T = void>(command: string, args?: Record<string, unknown>): Promise<T> {
  return invoke<T>(command, args);
}

// Picks the profile picture. An e2e build returns the path the scenario put on
// the window instead of opening the dialog.
export async function pickImageFile(): Promise<string | null> {
  if (import.meta.env.VITE_E2E && window.__taskflowImagePath) {
    const path = window.__taskflowImagePath;
    window.__taskflowImagePath = undefined;
    return path;
  }
  const selected = await open({
    multiple: false,
    directory: false,
    filters: [{ name: 'Images', extensions: ['png', 'jpg', 'jpeg', 'webp'] }],
  });
  return typeof selected === 'string' ? selected : null;
}
