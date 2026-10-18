import { describe, expect, it } from 'vitest';
import { settings, time } from './registry';

describe('the two modules the app shows', () => {
  it('are Time and Settings', () => {
    expect([time.title, settings.title]).toEqual(['Time', 'Settings']);
  });

  it('give each module its own icon', () => {
    expect(time.icon).toBeTruthy();
    expect(settings.icon).toBeTruthy();
    expect(time.icon).not.toBe(settings.icon);
  });

  it('give each module its sub-features in pill order', () => {
    expect({
      Time: time.subFeatures.map((sub) => sub.name),
      Settings: settings.subFeatures.map((sub) => sub.name),
    }).toEqual({
      Time: ['Tasks', 'Routines', 'Tracker', 'Reports'],
      Settings: ['Appearance', 'API Keys', 'Update'],
    });
  });

  it('give every sub-feature an icon and a component that loads on demand', async () => {
    for (const module of [time, settings]) {
      for (const sub of module.subFeatures) {
        expect(sub.icon).toBeTruthy();
        const loaded = await sub.load();
        expect(typeof loaded.default).toBe('function');
      }
    }
  });
});