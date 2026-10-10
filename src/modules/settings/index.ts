import SettingsIcon from '@lucide/svelte/icons/settings';
import Paintbrush from '@lucide/svelte/icons/paintbrush';
import KeyIcon from '@lucide/svelte/icons/key';
import RefreshCw from '@lucide/svelte/icons/refresh-cw';
import type { ModuleInfo } from '../types';

export const settings: ModuleInfo = {
  id: 'settings',
  title: 'Settings',
  icon: SettingsIcon,
  // In pill order. Each component loads the first time it's shown.
  subFeatures: [
    { id: 'appearance', name: 'Appearance', icon: Paintbrush, load: () => import('./Appearance.svelte') },
    { id: 'api-keys', name: 'API Keys', icon: KeyIcon, load: () => import('./ApiKeys.svelte') },
    { id: 'update', name: 'Update', icon: RefreshCw, load: () => import('./Update.svelte') },
  ],
};
