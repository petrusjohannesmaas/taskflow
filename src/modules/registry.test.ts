import { describe, expect, it } from 'vitest';
import { time } from './registry';
import { settings } from './settings';

describe('the app areas', () => {
  it('call the screens Time and Settings', () => {
    expect([time.title, settings.title]).toEqual(['Time', 'Settings']);
  });

  it('give each area its own icon', () => {
    expect(time.icon).toBeTruthy();
    expect(settings.icon).toBeTruthy();
    expect(time.icon).not.toBe(settings.icon);
  });

  it('give Time its sub-features in pill order', () => {
    expect(time.subFeatures.map((sub) => sub.name)).toEqual(['Tasks', 'Routines', 'Tracker', 'Reports']);
  });

  it('hides Settings behind a page rather than a list of sub-features', () => {
    expect('subFeatures' in settings).toBe(false);
  });

  it('give every Time sub-feature an icon and a component that loads on demand', async () => {
    for (const sub of time.subFeatures) {
      expect(sub.icon).toBeTruthy();
      const loaded = await sub.load();
      expect(typeof loaded.default).toBe('function');
    }
  });
});
