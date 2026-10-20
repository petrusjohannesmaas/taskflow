import { time } from '../modules/registry';

export type Area = 'time' | 'settings';

// Lives in memory only, so a restart opens on Tasks again.
let area = $state<Area>('time');
// Leaving Settings keeps the Time screen the user was on.
let timeIndex = $state(0);

const wrapIn = (length: number, index: number) => (index + length) % length;

export const navigation = {
  get area() {
    return area;
  },
  get activeIndex() {
    return timeIndex;
  },
  get activeSubFeature() {
    return time.subFeatures[timeIndex];
  },

  // Moves along the four Time icons, wrapping at the ends. Settings has no pill,
  // so Up and Down do nothing there and report that they used no key.
  next(): boolean {
    if (area === 'settings') return false;
    timeIndex = wrapIn(time.subFeatures.length, timeIndex + 1);
    return true;
  },

  previous(): boolean {
    if (area === 'settings') return false;
    timeIndex = wrapIn(time.subFeatures.length, timeIndex - 1);
    return true;
  },

  // A click on one of the Time pill's buttons.
  selectSubFeature(index: number) {
    if (area === 'settings') return;
    timeIndex = wrapIn(time.subFeatures.length, index);
  },

  // The header's Settings button.
  openSettings() {
    area = 'settings';
  },

  // Leaves Settings for the Time screen the user left, and reports whether it
  // did. A Time screen has nowhere to go back to.
  back() {
    if (area !== 'settings') return false;
    area = 'time';
    return true;
  },
};
