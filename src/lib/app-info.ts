import { parseAttribution } from '$lib/components/shell';
import attributionHtml from '../../logo-attribution.txt?raw';
import logo from '../assets/brand/logo.png';

// What the sidebar and Settings, Info show. The logo credit comes from
// logo-attribution.txt at the project root, as Flaticon hands it out.
export const appInfo = {
  name: 'Taskflow',
  description: 'Tasks, routines and time tracking for the day.',
  logo,
  attribution: parseAttribution(attributionHtml),
};
