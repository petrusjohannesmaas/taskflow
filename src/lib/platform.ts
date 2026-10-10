import { exit, getVersion } from '@tauri-apps/api/app';
import { invoke } from '@tauri-apps/api/core';
import { LazyStore } from '@tauri-apps/plugin-store';

// End-to-end builds keep their own settings file, so test runs never touch the
// user's settings.
const store = new LazyStore(import.meta.env.VITE_E2E ? 'settings.e2e.json' : 'settings.json', {
  autoSave: false,
});

export type SavedSettings = { theme?: unknown; accent?: unknown };

export async function getAppVersion(): Promise<string> {
  return getVersion();
}

export async function loadSettings(): Promise<SavedSettings> {
  const [theme, accent] = await Promise.all([store.get('theme'), store.get('accent')]);
  return { theme, accent };
}

export async function saveSettings(values: { theme: string; accent: string }): Promise<void> {
  await store.set('theme', values.theme);
  await store.set('accent', values.accent);
  await store.save();
}

export async function quit(): Promise<void> {
  await exit(0);
}

// Calls a backend command. A module's api.ts uses this to give each command a
// typed function, so this file stays the only one that imports Tauri.
export async function call<T = void>(command: string, args?: Record<string, unknown>): Promise<T> {
  return invoke<T>(command, args);
}
