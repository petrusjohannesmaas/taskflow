import { describe, expect, it } from 'vitest';
import { mockIPC } from '@tauri-apps/api/mocks';
import { call, getAppVersion } from './platform';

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
