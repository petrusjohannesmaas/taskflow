import { exit, getVersion } from '@tauri-apps/api/app';
import { invoke } from '@tauri-apps/api/core';
import { open } from '@tauri-apps/plugin-dialog';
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

// The KeePass database from last time. Only the path is kept, never anything
// from inside the file.
export async function loadVaultPath(): Promise<string | undefined> {
  const path = await store.get('vaultPath');
  return typeof path === 'string' && path ? path : undefined;
}

export async function saveVaultPath(path: string): Promise<void> {
  await store.set('vaultPath', path);
  await store.save();
}

// WebDriver cannot drive the system file dialog, and the app's own invoke calls
// cannot be intercepted. So an end-to-end build lets a scenario set the answer
// on the window first.
type DialogAnswer = { __knipmesDialogAnswer?: string | null };

// Asks the system file dialog for one .kdbx file. Returns null when the user
// cancels.
export async function pickDatabase(): Promise<string | null> {
  if (import.meta.env.VITE_E2E) {
    const answer = (window as unknown as DialogAnswer).__knipmesDialogAnswer;
    if (answer !== undefined) return answer;
  }

  return open({
    multiple: false,
    directory: false,
    filters: [{ name: 'KeePass database', extensions: ['kdbx'] }],
  });
}

export async function quit(): Promise<void> {
  await exit(0);
}

// Calls a backend command. A module's api.ts uses this to give each command a
// typed function, so this file stays the only one that imports Tauri.
export async function call<T = void>(command: string, args?: Record<string, unknown>): Promise<T> {
  return invoke<T>(command, args);
}
