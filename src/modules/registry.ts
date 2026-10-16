import { settings } from './settings';
import { time } from './time';

// The two modules the app shows: the Time screens, and the Settings behind the
// gear. A module's folder holds its metadata in index.ts and one .svelte file
// per sub-feature, which loads the first time it is shown.
export { settings, time };