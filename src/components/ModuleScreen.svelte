<script lang="ts">
  import ArrowLeft from '@lucide/svelte/icons/arrow-left';
  import SubFeaturePill from './SubFeaturePill.svelte';
  import type { ModuleInfo } from '../modules/types';

  let {
    module,
    active,
    onback,
    onselect,
  }: { module: ModuleInfo; active: number; onback: () => void; onselect: (index: number) => void } = $props();

  const subFeature = $derived(module.subFeatures[active]);
</script>

<section class="relative flex h-screen w-screen flex-col bg-window text-window-fg" aria-labelledby="module-title">
  <header class="flex items-center justify-between px-6 pt-5">
    <button
      type="button"
      aria-label="Back"
      class="flex items-center gap-2 rounded-md px-3 py-1.5 text-sm text-dim hover:bg-card hover:text-window-fg"
      onclick={onback}
    >
      <ArrowLeft aria-hidden="true" class="size-4" />
      <span>Back</span>
    </button>
    <h1 id="module-title" class="text-2xl font-semibold">{module.title}</h1>
  </header>

  <!-- Leaves room on the right for the pill. -->
  <div class="min-h-0 flex-1 px-6 pr-24 pb-6" data-testid="sub-feature">
    {#key subFeature.id}
      {#await subFeature.load()}
        <p class="text-dim">Loading {subFeature.name}…</p>
      {:then loaded}
        <loaded.default {subFeature} />
      {:catch error}
        <p class="text-dim">{subFeature.name} could not be loaded: {error}</p>
      {/await}
    {/key}
  </div>

  <SubFeaturePill subFeatures={module.subFeatures} {active} {onselect} />
</section>
