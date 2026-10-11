import Clock from '@lucide/svelte/icons/clock';
import CalendarCheck from '@lucide/svelte/icons/calendar-check';
import ListChecks from '@lucide/svelte/icons/list-checks';
import Timer from '@lucide/svelte/icons/timer';
import ChartColumn from '@lucide/svelte/icons/chart-column';
import type { ModuleInfo } from '../types';

export const time: ModuleInfo = {
  id: 'time',
  title: 'Time',
  icon: Clock,
  // In pill order. Each component loads the first time it's shown.
  subFeatures: [
    { id: 'tasks', name: 'Tasks', icon: ListChecks, load: () => import('./Tasks.svelte') },
    { id: 'routines', name: 'Routines', icon: CalendarCheck, load: () => import('./Routines.svelte') },
    { id: 'tracker', name: 'Tracker', icon: Timer, load: () => import('./Tracker.svelte') },
    { id: 'reports', name: 'Reports', icon: ChartColumn, load: () => import('./Reports.svelte') },
  ],
};
