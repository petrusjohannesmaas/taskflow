import KeyRound from '@lucide/svelte/icons/key-round';
import BookKey from '@lucide/svelte/icons/book-key';
import Dices from '@lucide/svelte/icons/dices';
import ShieldCheck from '@lucide/svelte/icons/shield-check';
import type { ModuleInfo } from '../types';

export const passwords: ModuleInfo = {
  id: 'passwords',
  title: 'Passwords',
  icon: KeyRound,
  // In pill order. Each component loads the first time it's shown.
  subFeatures: [
    { id: 'index', name: 'Index', icon: BookKey, load: () => import('./Index.svelte') },
    { id: 'generator', name: 'Generator', icon: Dices, load: () => import('./Generator.svelte') },
    { id: 'totp', name: 'TOTP', icon: ShieldCheck, load: () => import('./Totp.svelte') },
  ],
};
