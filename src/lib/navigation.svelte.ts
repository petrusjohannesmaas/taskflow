import { settings, time } from '../modules/registry';
import type { ModuleInfo } from '../modules/types';

export type Area = 'time' | 'settings';

// Lives in memory only, so a restart opens on Tasks again.
let area = $state<Area>('time');
// The active sub-feature of each area. Leaving Settings keeps the Time one.
let timeIndex = $state(0);
let settingsIndex = $state(0);
// The Time pill's fifth stop, after its four icons. It shows no sub-feature, so
// the screen behind it stays as it was.
let onGear = $state(false);

const wrapIn = (length: number, index: number) => (index + length) % length;

export const navigation = {
  get area() {
    return area;
  },
  // The module on screen.
  get openModule(): ModuleInfo {
    return area === 'time' ? time : settings;
  },
  get activeIndex() {
    return area === 'time' ? timeIndex : settingsIndex;
  },
  get activeSubFeature() {
    return this.openModule.subFeatures[this.activeIndex];
  },
  // True while the gear holds the Time pill's focus.
  get gearActive() {
    return area === 'time' && onGear;
  },

  // Moves the focus along the area's pill, wrapping at the ends. The Time pill
  // has the gear as a fifth stop, which the Settings pill has not.
  next() {
    if (area === 'settings') {
      settingsIndex = wrapIn(settings.subFeatures.length, settingsIndex + 1);
      return;
    }
    if (onGear) {
      onGear = false;
      timeIndex = 0;
    } else if (timeIndex === time.subFeatures.length - 1) {
      onGear = true;
    } else {
      timeIndex += 1;
    }
  },

  previous() {
    if (area === 'settings') {
      settingsIndex = wrapIn(settings.subFeatures.length, settingsIndex - 1);
      return;
    }
    if (onGear) {
      onGear = false;
      timeIndex = time.subFeatures.length - 1;
    } else if (timeIndex === 0) {
      onGear = true;
    } else {
      timeIndex -= 1;
    }
  },

  // A click on one of the module's own pill buttons, which never lands on the
  // gear.
  selectSubFeature(index: number) {
    if (area === 'settings') {
      settingsIndex = wrapIn(settings.subFeatures.length, index);
    } else {
      onGear = false;
      timeIndex = wrapIn(time.subFeatures.length, index);
    }
  },

  // The gear opens Settings on its first sub-feature.
  openSettings() {
    area = 'settings';
    settingsIndex = 0;
  },

  // Leaves Settings for the Time screen the user left, and reports whether it
  // did. A Time screen has nowhere to go back to.
  back() {
    if (area !== 'settings') return false;
    area = 'time';
    return true;
  },
};