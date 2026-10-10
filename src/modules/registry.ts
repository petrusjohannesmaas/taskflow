import Power from '@lucide/svelte/icons/power';
import type { IconComponent, ModuleInfo } from './types';
import { tasks } from './tasks';
import { passwords } from './passwords';
import { design } from './design';
import { processes } from './processes';
import { databases } from './databases';
import { settings } from './settings';

export type MenuItem = {
  id: string;
  title: string;
  icon: IconComponent;
  // Quit is an action, so it has no module.
  module?: ModuleInfo;
};

const fromModule = (module: ModuleInfo): MenuItem => ({ ...module, module });

// The main menu, in order. To add a module, create its folder and add it here.
export const menuItems: MenuItem[] = [
  fromModule(tasks),
  fromModule(passwords),
  fromModule(design),
  fromModule(processes),
  fromModule(databases),
  fromModule(settings),
  { id: 'quit', title: 'Quit', icon: Power },
];
