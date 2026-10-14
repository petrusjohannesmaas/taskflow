import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mockIPC } from '@tauri-apps/api/mocks';
import { fakeStore } from '../test/fake-store';
import { call, getAppVersion, pickDatabase } from './platform';

describe('getAppVersion', () => {
  it('returns the version the backend sends back', async () => {
    mockIPC((cmd) => (cmd === 'plugin:app|version' ? '0.1.0' : undefined));

    await expect(getAppVersion()).resolves.toBe('0.1.0');
  });
});

describe('call', () => {
  it('invokes the command with its arguments and returns the answer', async () => {
    mockIPC((cmd, args) => (cmd === 'add' ? (args as { a: number; b: number }).a + (args as { a: number; b: number }).b : undefined));

    await expect(call<number>('add', { a: 2, b: 3 })).resolves.toBe(5);
  });

  it('rejects with the error the command returned', async () => {
    mockIPC(() => {
      throw { kind: 'invalid', message: 'No.' };
    });

    await expect(call('anything')).rejects.toEqual({ kind: 'invalid', message: 'No.' });
  });
});

describe('the vault path', () => {
  // Fresh modules per test, so each test gets its own LazyStore.
  let platform: typeof import('./platform');

  beforeEach(async () => {
    vi.resetModules();
    platform = await import('./platform');
  });

  it('is undefined while none is saved', async () => {
    fakeStore();

    await expect(platform.loadVaultPath()).resolves.toBeUndefined();
  });

  it('is read back after it is saved, and the store is written to disk', async () => {
    const store = fakeStore();

    await platform.saveVaultPath('/home/me/Passwords.kdbx');

    await expect(platform.loadVaultPath()).resolves.toBe('/home/me/Passwords.kdbx');
    expect(store.saves).toEqual([{ vaultPath: '/home/me/Passwords.kdbx' }]);
  });

  it('is ignored when the saved value is not text', async () => {
    fakeStore({ vaultPath: 42 });

    await expect(platform.loadVaultPath()).resolves.toBeUndefined();
  });
});

describe('pickDatabase', () => {
  it('asks the system dialog for one .kdbx file and returns the path', async () => {
    let options: Record<string, unknown> | undefined;
    mockIPC((cmd, args) => {
      if (cmd !== 'plugin:dialog|open') return undefined;
      options = (args as { options: Record<string, unknown> }).options;
      return '/home/me/Passwords.kdbx';
    });

    await expect(pickDatabase()).resolves.toBe('/home/me/Passwords.kdbx');
    expect(options).toMatchObject({
      multiple: false,
      directory: false,
      filters: [{ name: 'KeePass database', extensions: ['kdbx'] }],
    });
  });

  it('returns null when the dialog is cancelled', async () => {
    mockIPC((cmd) => (cmd === 'plugin:dialog|open' ? null : undefined));

    await expect(pickDatabase()).resolves.toBeNull();
  });

  describe('in an end-to-end build', () => {
    const window_ = window as unknown as { __knipmesDialogAnswer?: string | null };

    afterEach(() => {
      vi.unstubAllEnvs();
      delete window_.__knipmesDialogAnswer;
    });

    it('returns the answer a scenario set, without opening the dialog', async () => {
      vi.stubEnv('VITE_E2E', '1');
      const opened = vi.fn();
      mockIPC((cmd) => opened(cmd));
      window_.__knipmesDialogAnswer = '/tmp/test.kdbx';

      await expect(pickDatabase()).resolves.toBe('/tmp/test.kdbx');
      expect(opened).not.toHaveBeenCalled();
    });

    it('treats a null answer as a cancel', async () => {
      vi.stubEnv('VITE_E2E', '1');
      window_.__knipmesDialogAnswer = null;

      await expect(pickDatabase()).resolves.toBeNull();
    });

    it('opens the dialog when no answer was set', async () => {
      vi.stubEnv('VITE_E2E', '1');
      mockIPC((cmd) => (cmd === 'plugin:dialog|open' ? '/home/me/Passwords.kdbx' : undefined));

      await expect(pickDatabase()).resolves.toBe('/home/me/Passwords.kdbx');
    });
  });

  it('ignores a set answer outside an end-to-end build', async () => {
    mockIPC((cmd) => (cmd === 'plugin:dialog|open' ? '/home/me/Passwords.kdbx' : undefined));
    (window as unknown as { __knipmesDialogAnswer?: string }).__knipmesDialogAnswer = '/tmp/test.kdbx';

    await expect(pickDatabase()).resolves.toBe('/home/me/Passwords.kdbx');

    delete (window as unknown as { __knipmesDialogAnswer?: string }).__knipmesDialogAnswer;
  });
});
