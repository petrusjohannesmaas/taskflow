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
    expect(navigation.openModule.title).toBe('Time');
    expect(navigation.activeSubFeature?.name).toBe('Tasks');
    expect(navigation.gearActive).toBe(false);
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

  it('selects a sub-feature directly, as a click does', () => {
    navigation.selectSubFeature(2);
    expect(navigation.activeSubFeature?.name).toBe('Tracker');
    expect(navigation.gearActive).toBe(false);
  });
});

describe('the gear on the Time pill', () => {
  it('is the stop after Reports, and the Time screen does not change there', () => {
    navigation.selectSubFeature(3);
    navigation.next();

    expect(navigation.gearActive).toBe(true);
    expect(navigation.activeSubFeature?.name).toBe('Reports');
  });

  it('is the stop above Tasks, and the Time screen does not change there', () => {
    navigation.previous();

    expect(navigation.gearActive).toBe(true);
    expect(navigation.activeSubFeature?.name).toBe('Tasks');
  });

  it('comes back to Tasks on the next Down', () => {
    navigation.next();
    navigation.next();
    navigation.next();
    navigation.next();
    expect(navigation.gearActive).toBe(true);

    navigation.next();
    expect(navigation.gearActive).toBe(false);
    expect(navigation.activeSubFeature?.name).toBe('Tasks');
  });

  it('comes back to Reports on the next Up', () => {
    navigation.previous();
    expect(navigation.gearActive).toBe(true);

    navigation.previous();
    expect(navigation.gearActive).toBe(false);
    expect(navigation.activeSubFeature?.name).toBe('Reports');
  });

  it('is left when a sub-feature is chosen', () => {
    navigation.previous();
    navigation.selectSubFeature(1);

    expect(navigation.gearActive).toBe(false);
    expect(navigation.activeSubFeature?.name).toBe('Routines');
  });
});

describe('Settings', () => {
  it('opens on Appearance', () => {
    navigation.openSettings();

    expect(navigation.area).toBe('settings');
    expect(navigation.openModule.title).toBe('Settings');
    expect(navigation.activeSubFeature?.name).toBe('Appearance');
  });

  it('moves through its three sub-features and wraps at the ends', () => {
    navigation.openSettings();
    navigation.next();
    expect(navigation.activeSubFeature?.name).toBe('API Keys');
    navigation.next();
    expect(navigation.activeSubFeature?.name).toBe('Update');
    navigation.next();
    expect(navigation.activeSubFeature?.name).toBe('Appearance');
    navigation.previous();
    expect(navigation.activeSubFeature?.name).toBe('Update');
  });

  it('has no gear', () => {
    navigation.openSettings();
    navigation.next();
    navigation.next();
    navigation.next();

    expect(navigation.gearActive).toBe(false);
    expect(navigation.activeSubFeature?.name).toBe('Appearance');
  });

  it('opens on Appearance again after a restart of the walk', () => {
    navigation.openSettings();
    navigation.next();
    navigation.back();
    navigation.openSettings();

    expect(navigation.activeSubFeature?.name).toBe('Appearance');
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