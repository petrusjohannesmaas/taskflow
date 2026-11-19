// Every Lucide icon is known offline. The shortlist fills the picker, and a
// typed name previews any icon in the package. Only the icons actually shown
// are loaded.
import type { Component } from 'svelte';

const modules = import.meta.glob<{ default: Component }>('/node_modules/@lucide/svelte/dist/icons/*.svelte');

const NAME = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** The icon a new block starts on. */
export const DEFAULT_ICON = 'circle-check';

/** About forty icons that suit a daily routine. */
export const SHORTLIST = [
  'sunrise',
  'sun',
  'moon',
  'sun-moon',
  'coffee',
  'dumbbell',
  'footprints',
  'book-open',
  'bed',
  'utensils',
  'droplet',
  'pill',
  'brain',
  'briefcase',
  'laptop',
  'mail',
  'phone',
  'headphones',
  'heart',
  'bike',
  'leaf',
  'house',
  'shower-head',
  'list-checks',
  'pen-line',
  'book',
  'church',
  'hand-heart',
  'baby',
  'dog',
  'car',
  'shopping-cart',
  'sparkles',
  'timer',
  'alarm-clock',
  'glass-water',
  'apple',
  'salad',
  'flower',
  'circle-check',
];

export function isKnownIcon(name: string): boolean {
  return NAME.test(name) && iconPath(name) in modules;
}

function iconPath(name: string): string {
  return `/node_modules/@lucide/svelte/dist/icons/${name}.svelte`;
}

/** The icon component for a Lucide name, or null when there is no such icon. */
export async function loadIcon(name: string): Promise<Component | null> {
  if (!isKnownIcon(name)) return null;
  const load = modules[iconPath(name)];
  const module = await load();
  return module.default;
}
