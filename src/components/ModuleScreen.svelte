<script lang="ts">
  import AppHeader from './AppHeader.svelte';
  import SubFeaturePill from './SubFeaturePill.svelte';
  import type { ModuleInfo } from '../modules/types';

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

  const subFeature = $derived(module.subFeatures[active]);
</script>

<section class="relative flex h-screen w-screen flex-col bg-background text-foreground" aria-labelledby="module-title">
  <AppHeader {onsettings} />
  <!-- The header carries the logo rather than the name, so the title stays for
       screen readers and keeps the page's heading. -->
  <h1 id="module-title" class="sr-only">{module.title}</h1>

  <!-- Leaves room on the right for the pill. The id names the sub-feature on
       screen, which the pill's highlight follows. -->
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

  <SubFeaturePill subFeatures={module.subFeatures} {active} {onselect} />
</section>
