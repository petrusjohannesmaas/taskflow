import Cpu from '@lucide/svelte/icons/cpu';
import Activity from '@lucide/svelte/icons/activity';
import Network from '@lucide/svelte/icons/network';
import Server from '@lucide/svelte/icons/server';
import type { ModuleInfo } from '../types';

export const processes: ModuleInfo = {
  id: 'processes',
  title: 'Processes',
  icon: Cpu,
  // In pill order. Each component loads the first time it's shown.
  subFeatures: [
    { id: 'processes', name: 'Processes', icon: Activity, load: () => import('./Processes.svelte') },
    { id: 'ports', name: 'Ports', icon: Network, load: () => import('./Ports.svelte') },
    { id: 'services', name: 'Services', icon: Server, load: () => import('./Services.svelte') },
  ],
};
