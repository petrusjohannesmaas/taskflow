import { beforeEach, describe, expect, it, vi } from 'vitest';

// Fresh module state per test.
let navigation: typeof import('./navigation.svelte').navigation;

beforeEach(async () => {
  vi.resetModules();
  ({ navigation } = await import('./navigation.svelte'));
});

describe('main menu selection', () => {
  it('selects Tasks at start', () => {
    expect(navigation.selected.title).toBe('Tasks');
  });

  it('moves to the next and previous item', () => {
    navigation.next();
    navigation.next();
    expect(navigation.selected.title).toBe('Design');

    navigation.previous();
    expect(navigation.selected.title).toBe('Passwords');
  });

  it('wraps around at the ends of the list', () => {
    navigation.previous();
    expect(navigation.selected.title).toBe('Quit');

    navigation.next();
    expect(navigation.selected.title).toBe('Tasks');
  });

  it('selects an item directly, as hovering does', () => {
    navigation.select(4);
    expect(navigation.selected.title).toBe('Databases');
    expect(navigation.selectedIndex).toBe(4);
  });
});

describe('opening modules', () => {
  it('opens the module behind a menu item', () => {
    navigation.activate(2);
    expect(navigation.openModule?.title).toBe('Design');
  });

  it('goes back to the menu with the module still selected', () => {
    navigation.activate(4);
    navigation.back();
    expect(navigation.openModule).toBeNull();
    expect(navigation.selected.title).toBe('Databases');
  });

  it('starts on the main menu', () => {
    expect(navigation.openModule).toBeNull();
  });
});
