import { describe, expect, it } from 'vitest';
import { menuItems } from './registry';

describe('menu registry', () => {
  it('lists the menu items in order', () => {
    expect(menuItems.map((item) => item.title)).toEqual([
      'Time',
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
      'time',
      'passwords',
      'design',
      'processes',
      'databases',
      'settings',
    ]);
    expect(menuItems.at(-1)?.id).toBe('quit');
    expect(menuItems.at(-1)?.module).toBeUndefined();
  });

  it('gives each module its sub-features in pill order', () => {
    expect(
      Object.fromEntries(
        menuItems.filter((item) => item.module).map((item) => [item.title, item.module!.subFeatures.map((sub) => sub.name)]),
      ),
    ).toEqual({
      Time: ['Tasks', 'Routines', 'Tracker', 'Reports'],
      Passwords: ['Index', 'Generator', 'TOTP'],
      Design: ['Colour Picker', 'Image Tools', 'Background Remover'],
      Processes: ['Processes', 'Ports', 'Services'],
      Databases: ['Connections', 'Explorer', 'Queries'],
      Settings: ['Appearance', 'API Keys', 'Update'],
    });
  });

  it('gives every sub-feature an icon and a component that loads on demand', async () => {
    for (const item of menuItems.filter((i) => i.module)) {
      for (const sub of item.module!.subFeatures) {
        expect(sub.icon).toBeTruthy();
        const loaded = await sub.load();
        expect(typeof loaded.default).toBe('function');
      }
    }
  });
});
