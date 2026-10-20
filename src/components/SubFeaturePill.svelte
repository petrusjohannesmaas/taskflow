<script lang="ts">
  import * as Tooltip from '$lib/components/ui/tooltip/index.js';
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
</script>

<nav
  aria-label="Sub-features"
  class="absolute top-1/2 right-4 flex -translate-y-1/2 flex-col gap-1.5 rounded-full border border-border bg-card p-1.5 shadow-sm"
>
  {#each subFeatures as sub, index (sub.id)}
    {@const isActive = index === active}
    <Tooltip.Root>
      <Tooltip.Trigger
        aria-label={sub.name}
        aria-current={isActive ? 'true' : undefined}
        class={[
          'flex size-10 items-center justify-center rounded-full transition-colors duration-150 motion-reduce:transition-none',
          isActive ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-background hover:text-foreground',
        ]}
        onclick={() => onselect(index)}
      >
        <sub.icon aria-hidden="true" class="size-5" />
      </Tooltip.Trigger>
      <Tooltip.Content role="tooltip" side="left" sideOffset={8}>{sub.name}</Tooltip.Content>
    </Tooltip.Root>
  {/each}
</nav>
