<script lang="ts">
  import ArrowLeft from '@lucide/svelte/icons/arrow-left';
  import SubFeaturePill from './SubFeaturePill.svelte';
  import type { ModuleInfo, PillAction } from '../modules/types';

  let {
    module,
    active,
    onback,
    onselect,
    action,
    actionActive,
  }: {
    module: ModuleInfo;
    active: number;
    // Back is shown only where there is somewhere to go back to, which is
    // Settings and nowhere else.
    onback?: () => void;
    onselect: (index: number) => void;
    action?: PillAction;
    actionActive?: boolean;
  } = $props();

  const subFeature = $derived(module.subFeatures[active]);
</script>

<section class="relative flex h-screen w-screen flex-col bg-background text-foreground" aria-labelledby="module-title">
  <header class="flex items-center justify-between px-6 pt-5">
    {#if onback}
      <button
        type="button"
        aria-label="Back"
        class="flex items-center gap-2 rounded-md px-3 py-1.5 text-sm text-muted-foreground hover:bg-card hover:text-foreground"
        onclick={onback}
      >
        <ArrowLeft aria-hidden="true" class="size-4" />
        <span>Back</span>
      </button>
    {/if}
    <h1 id="module-title" class="ml-auto text-2xl font-semibold">{module.title}</h1>
  </header>

  <!-- Leaves room on the right for the pill. The id names the sub-feature on
       screen, which the pill's highlight moves away from when the gear is the
       focused stop. -->
  <div class="min-h-0 flex-1 px-6 pr-24 pb-6" data-testid="sub-feature" data-sub-feature={subFeature.id}>
    {#key subFeature.id}
      {#await subFeature.load()}
        <p class="text-muted-foreground">Loading {subFeature.name}…</p>
      {:then loaded}
        <loaded.default {subFeature} />
      {:catch error}
        <p class="text-muted-foreground">{subFeature.name} could not be loaded: {error}</p>
      {/await}
    {/key}
  </div>

  <SubFeaturePill subFeatures={module.subFeatures} {active} {onselect} {action} {actionActive} />
</section>