<script lang="ts">
  import { TooltipProvider } from '$lib/components/ui/tooltip/index.js';
  import ModuleScreen from '../components/ModuleScreen.svelte';
  import type { ModuleInfo } from '../modules/types';

  // The app holds the one Tooltip.Provider, so a component test wraps the
  // screen in the same provider to give the pill's tooltips their context.
  let {
    module,
    active,
    onselect,
    onsettings,
  }: {
    module: ModuleInfo;
    active: number;
    onselect: (index: number) => void;
    onsettings: () => void;
  } = $props();
</script>

<TooltipProvider delayDuration={0}>
  <ModuleScreen {module} {active} {onselect} {onsettings} />
</TooltipProvider>
