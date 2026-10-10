import { menuItems } from '../modules/registry';
import { quit } from './platform';

// Lives in memory only, so a restart selects Tasks again.
let selectedIndex = $state(0);

const wrap = (index: number) => (index + menuItems.length) % menuItems.length;

export const navigation = {
  get selectedIndex() {
    return selectedIndex;
  },
  get selected() {
    return menuItems[selectedIndex];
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

  // Opens the item at the index: Quit closes the app at once, with no
  // confirmation.
  activate(index: number) {
    selectedIndex = wrap(index);
    if (menuItems[selectedIndex].id === 'quit') {
      void quit();
    }
  },
};
