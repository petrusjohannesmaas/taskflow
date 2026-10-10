import { menuItems } from '../modules/registry';
import type { ModuleInfo } from '../modules/types';
import { quit } from './platform';

// Lives in memory only, so a restart selects Tasks again.
let selectedIndex = $state(0);
let openModule = $state<ModuleInfo | null>(null);
let subIndex = $state(0);

const wrapIn = (length: number, index: number) => (index + length) % length;
const wrap = (index: number) => wrapIn(menuItems.length, index);
const wrapSub = (index: number) => (openModule ? wrapIn(openModule.subFeatures.length, index) : 0);

export const navigation = {
  get selectedIndex() {
    return selectedIndex;
  },
  get selected() {
    return menuItems[selectedIndex];
  },
  // The module on screen, or null on the main menu.
  get openModule() {
    return openModule;
  },
  get activeSubIndex() {
    return subIndex;
  },
  // The open module's sub-feature on screen, or null on the main menu.
  get activeSubFeature() {
    return openModule?.subFeatures[subIndex] ?? null;
  },

  select(index: number) {
    selectedIndex = wrap(index);
  },
  next() {
    selectedIndex = wrap(selectedIndex + 1);
  },
  previous() {
    selectedIndex = wrap(selectedIndex - 1);
  },

  // Opens the item at the index: a module's screen, or for Quit, closes the
  // app at once with no confirmation.
  activate(index: number) {
    selectedIndex = wrap(index);
    const item = menuItems[selectedIndex];
    if (item.module) {
      // A module always opens on its first sub-feature.
      subIndex = 0;
      openModule = item.module;
    } else {
      // A failed quit leaves the app open, so it is reported rather than
      // discarded.
      quit().catch((error: unknown) => console.error('Could not quit', error));
    }
  },

  // Returns to the main menu. The module stays selected.
  back() {
    openModule = null;
  },

  selectSubFeature(index: number) {
    subIndex = wrapSub(index);
  },
  nextSubFeature() {
    subIndex = wrapSub(subIndex + 1);
  },
  previousSubFeature() {
    subIndex = wrapSub(subIndex - 1);
  },
};
