import { mockIPC } from '@tauri-apps/api/mocks';

// An in-memory stand-in for tauri-plugin-store, answering the IPC commands
// that LazyStore sends.
export function fakeStore(initial: Record<string, unknown> = {}) {
  const data = new Map<string, unknown>(Object.entries(initial));
  const saves: Record<string, unknown>[] = [];
  const paths: string[] = [];

  mockIPC((cmd, args) => {
    const a = (args ?? {}) as Record<string, unknown>;
    switch (cmd) {
      case 'plugin:store|load':
        paths.push(a.path as string);
        return 1;
      case 'plugin:store|get':
        return [data.get(a.key as string) ?? null, data.has(a.key as string)];
      case 'plugin:store|set':
        data.set(a.key as string, a.value);
        return null;
      case 'plugin:store|save':
        saves.push(Object.fromEntries(data));
        return null;
      default:
        return undefined;
    }
  });

  return { data, saves, paths };
}
