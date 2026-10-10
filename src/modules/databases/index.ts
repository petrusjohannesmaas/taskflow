import Database from '@lucide/svelte/icons/database';
import Plug from '@lucide/svelte/icons/plug';
import TableProperties from '@lucide/svelte/icons/table-properties';
import FileCode from '@lucide/svelte/icons/file-code';
import type { ModuleInfo } from '../types';

export const databases: ModuleInfo = {
  id: 'databases',
  title: 'Databases',
  icon: Database,
  // In pill order. Each component loads the first time it's shown.
  subFeatures: [
    { id: 'connections', name: 'Connections', icon: Plug, load: () => import('./Connections.svelte') },
    { id: 'explorer', name: 'Explorer', icon: TableProperties, load: () => import('./Explorer.svelte') },
    { id: 'queries', name: 'Queries', icon: FileCode, load: () => import('./Queries.svelte') },
  ],
};
