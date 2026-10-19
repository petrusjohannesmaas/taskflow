import SettingsIcon from '@lucide/svelte/icons/settings';

// Settings is one page rather than a module with sub-features. The header and
// the page take its title and icon from here.
export const settings = {
  id: 'settings',
  title: 'Settings',
  icon: SettingsIcon,
} as const;
