import { beforeEach, describe, expect, it, vi } from 'vitest';

// Fresh module state per test.
let navigation: typeof import('./navigation.svelte').navigation;

beforeEach(async () => {
  vi.resetModules();
  ({ navigation } = await import('./navigation.svelte'));
});

describe('the Time area', () => {
  it('opens on Tasks', () => {
    expect(navigation.area).toBe('time');
    expect(navigation.activeSubFeature?.name).toBe('Tasks');
  });

  it('moves to the next and previous sub-feature, wrapping at the ends', () => {
    navigation.next();
    expect(navigation.activeSubFeature?.name).toBe('Routines');
    navigation.next();
    navigation.next();
    expect(navigation.activeSubFeature?.name).toBe('Reports');

    navigation.previous();
    expect(navigation.activeSubFeature?.name).toBe('Tracker');
  });

  it('wraps from Reports to Tasks and from Tasks to Reports', () => {
    navigation.selectSubFeature(3);
    navigation.next();
    expect(navigation.activeSubFeature?.name).toBe('Tasks');

    navigation.previous();
    expect(navigation.activeSubFeature?.name).toBe('Reports');
  });

  it('selects a sub-feature directly, as a click does', () => {
    navigation.selectSubFeature(2);
    expect(navigation.activeSubFeature?.name).toBe('Tracker');
  });
});

describe('Settings', () => {
  it('opens without changing the Time screen underneath', () => {
    navigation.selectSubFeature(2);
    navigation.openSettings();

    expect(navigation.area).toBe('settings');
    expect(navigation.activeSubFeature?.name).toBe('Tracker');
  });

  it('leaves Up and Down alone, and reports that they did nothing', () => {
    navigation.openSettings();

    expect(navigation.next()).toBe(false);
    expect(navigation.previous()).toBe(false);
    expect(navigation.area).toBe('settings');
  });

  it('ignores a click on a Time sub-feature', () => {
    navigation.openSettings();
    navigation.selectSubFeature(1);

    expect(navigation.area).toBe('settings');
    expect(navigation.activeSubFeature?.name).toBe('Tasks');
  });
});

describe('going back', () => {
  it('leaves Settings for the Time screen the user left', () => {
    navigation.selectSubFeature(2);
    navigation.openSettings();

    expect(navigation.back()).toBe(true);
    expect(navigation.area).toBe('time');
    expect(navigation.activeSubFeature?.name).toBe('Tracker');
  });

  it('does nothing on a Time screen, and reports it', () => {
    expect(navigation.back()).toBe(false);
    expect(navigation.area).toBe('time');
    expect(navigation.activeSubFeature?.name).toBe('Tasks');
  });
});
