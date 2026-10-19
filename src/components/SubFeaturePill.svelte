<script lang="ts">
  import Tooltip from './Tooltip.svelte';
  import type { SubFeature } from '../modules/types';

  let {
    subFeatures,
    active,
    onselect,
  }: {
    subFeatures: SubFeature[];
    active: number;
    onselect: (index: number) => void;
  } = $props();

  // The button whose tooltip shows. A real mouse fires mouseenter; WebDriver
  // only sends mousemove, so both set it.
  let hinted = $state<number | null>(null);
  const tooltipId = $props.id();
</script>

<nav
  aria-label="Sub-features"
  class="absolute top-1/2 right-4 flex -translate-y-1/2 flex-col gap-1.5 rounded-full border border-border bg-card p-1.5 shadow-sm"
>
  {#each subFeatures as sub, index (sub.id)}
    {@const isActive = index === active}
    <div class="relative">
      <button
        type="button"
        aria-label={sub.name}
        aria-current={isActive ? 'true' : undefined}
        aria-describedby={hinted === index ? `${tooltipId}-${index}` : undefined}
        class={[
          'flex size-10 items-center justify-center rounded-full transition-colors duration-150 motion-reduce:transition-none',
          isActive ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-background hover:text-foreground',
        ]}
        onclick={() => onselect(index)}
        onmouseenter={() => (hinted = index)}
        onmousemove={() => (hinted = index)}
        onmouseleave={() => (hinted = null)}
        onfocus={() => (hinted = index)}
        onblur={() => (hinted = null)}
      >
        <sub.icon aria-hidden="true" class="size-5" />
      </button>
      {#if hinted === index}
        <Tooltip id={`${tooltipId}-${index}`} text={sub.name} />
      {/if}
    </div>
  {/each}
</nav>
