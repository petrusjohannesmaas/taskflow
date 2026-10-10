import ListTodo from '@lucide/svelte/icons/list-todo';
import ListChecks from '@lucide/svelte/icons/list-checks';
import Timer from '@lucide/svelte/icons/timer';
import ChartColumn from '@lucide/svelte/icons/chart-column';
import type { ModuleInfo } from '../types';

export const tasks: ModuleInfo = {
  id: 'tasks',
  title: 'Tasks',
  icon: ListTodo,
  // In pill order. Each component loads the first time it's shown.
  subFeatures: [
    { id: 'tasks', name: 'Tasks', icon: ListChecks, load: () => import('./Tasks.svelte') },
    { id: 'tracker', name: 'Tracker', icon: Timer, load: () => import('./Tracker.svelte') },
    { id: 'reports', name: 'Reports', icon: ChartColumn, load: () => import('./Reports.svelte') },
  ],
};
