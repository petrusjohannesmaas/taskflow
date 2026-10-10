import Palette from '@lucide/svelte/icons/palette';
import Pipette from '@lucide/svelte/icons/pipette';
import Image from '@lucide/svelte/icons/image';
import Eraser from '@lucide/svelte/icons/eraser';
import type { ModuleInfo } from '../types';

export const design: ModuleInfo = {
  id: 'design',
  title: 'Design',
  icon: Palette,
  // In pill order. Each component loads the first time it's shown.
  subFeatures: [
    { id: 'colour-picker', name: 'Colour Picker', icon: Pipette, load: () => import('./ColourPicker.svelte') },
    { id: 'image-tools', name: 'Image Tools', icon: Image, load: () => import('./ImageTools.svelte') },
    { id: 'background-remover', name: 'Background Remover', icon: Eraser, load: () => import('./BackgroundRemover.svelte') },
  ],
};
