import { describe, expect, it } from 'vitest';
import { menuItems } from './registry';

describe('menu registry', () => {
  it('lists the menu items in order', () => {
    expect(menuItems.map((item) => item.title)).toEqual([
      'Tasks',
      'Passwords',
      'Design',
      'Processes',
      'Databases',
      'Settings',
      'Quit',
    ]);
  });

  it('gives every item its own icon', () => {
    const icons = menuItems.map((item) => item.icon);
    expect(icons.every(Boolean)).toBe(true);
    expect(new Set(icons).size).toBe(icons.length);
  });

  it('backs every item except Quit with a module', () => {
    expect(menuItems.filter((item) => item.module).map((item) => item.module!.id)).toEqual([
      'tasks',
      'passwords',
      'design',
      'processes',
      'databases',
      'settings',
    ]);
    expect(menuItems.at(-1)?.id).toBe('quit');
    expect(menuItems.at(-1)?.module).toBeUndefined();
  });
});
