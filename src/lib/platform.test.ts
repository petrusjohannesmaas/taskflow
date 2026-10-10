import { describe, expect, it } from 'vitest';
import { mockIPC } from '@tauri-apps/api/mocks';
import { getAppVersion } from './platform';

describe('getAppVersion', () => {
  it('returns the version the backend sends back', async () => {
    mockIPC((cmd) => (cmd === 'plugin:app|version' ? '0.1.0' : undefined));

    await expect(getAppVersion()).resolves.toBe('0.1.0');
  });
});
