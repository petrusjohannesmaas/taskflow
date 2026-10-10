import { menuItems } from '../modules/registry';
import type { ModuleInfo } from '../modules/types';
import { quit } from './platform';

// Lives in memory only, so a restart selects Tasks again.
let selectedIndex = $state(0);
let openModule = $state<ModuleInfo | null>(null);

const wrap = (index: number) => (index + menuItems.length) % menuItems.length;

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
    if (item.module) openModule = item.module;
    else void quit();
  },

  // Returns to the main menu. The module stays selected.
  back() {
    openModule = null;
  },
};
