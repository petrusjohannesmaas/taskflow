import type { SettingsSectionId } from '$lib/components/shell';
import { time } from '../modules/registry';

export type Area = 'time' | 'settings';

// Lives in memory only, so a restart opens on Tasks again.
let area = $state<Area>('time');
// Leaving Settings keeps the Time screen the user was on.
let timeIndex = $state(0);
let settingsSection = $state<SettingsSectionId>('appearance');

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
  get settingsSection() {
    return settingsSection;
  },
  set settingsSection(section: SettingsSectionId) {
    settingsSection = section;
  },

  // A sidebar click: Settings, or a Time screen by its sub-feature id. Tasks
  // is the sidebar's Home.
  go(id: string) {
    if (id === 'settings') {
      this.openSettings();
      return;
    }
    const index = time.subFeatures.findIndex((subFeature) => subFeature.id === id);
    if (index === -1) return;
    area = 'time';
    timeIndex = index;
  },

  // Moves along the four Time screens, wrapping at the ends. Up and Down do nothing
  // in Settings and report that they used no key.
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

  // Picks a Time screen by its place in the list.
  selectSubFeature(index: number) {
    if (area === 'settings') return;
    timeIndex = wrapIn(time.subFeatures.length, index);
  },

  // The sidebar's Settings button opens Appearance. The profile menu opens
  // Profile.
  openSettings(section: SettingsSectionId = 'appearance') {
    settingsSection = section;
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
