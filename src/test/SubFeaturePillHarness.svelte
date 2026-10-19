<script lang="ts">
  import { TooltipProvider } from '$lib/components/ui/tooltip/index.js';
  import SubFeaturePill from '../components/SubFeaturePill.svelte';
  import type { SubFeature } from '../modules/types';

  // The app holds the one Tooltip.Provider, so a component test wraps the pill
  // in the same provider to give the tooltips their context.
  let {
    subFeatures,
    active,
    onselect,
  }: {
    subFeatures: SubFeature[];
    active: number;
    onselect: (index: number) => void;
  } = $props();
</script>

<TooltipProvider delayDuration={0}>
  <SubFeaturePill {subFeatures} {active} {onselect} />
</TooltipProvider>
