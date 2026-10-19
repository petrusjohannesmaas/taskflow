<script lang="ts">
  import Tooltip from './Tooltip.svelte';
  import type { PillAction, SubFeature } from '../modules/types';

  let {
    subFeatures,
    active,
    onselect,
    action,
    actionActive = false,
  }: {
    subFeatures: SubFeature[];
    active: number;
    onselect: (index: number) => void;
    action?: PillAction;
    actionActive?: boolean;
  } = $props();

  // The button whose tooltip shows. A real mouse fires mouseenter; WebDriver
  // only sends mousemove, so both set it.
  let hinted = $state<number | null>(null);
  const tooltipId = $props.id();

  let actionButton = $state<HTMLButtonElement | undefined>(undefined);
  let iconButtons = $state<(HTMLButtonElement | undefined)[]>([]);
  // Up or Down moves the focus onto the gear when the stop lands on it, so Enter
  // and a click reach the button. When the stop moves off it again the focus
  // follows to the active icon, so Enter on a Time screen does not open Settings.
  let wasActionActive = false;
  $effect(() => {
    if (actionActive) actionButton?.focus();
    else if (wasActionActive) iconButtons[active]?.focus();
    wasActionActive = actionActive;
  });
</script>

<nav
  aria-label="Sub-features"
  class="absolute top-1/2 right-4 flex -translate-y-1/2 flex-col gap-1.5 rounded-full border border-border bg-card p-1.5 shadow-sm"
>
  {#each subFeatures as sub, index (sub.id)}
    {@const isActive = index === active && !actionActive}
    <div class="relative">
      <button
        type="button"
        bind:this={iconButtons[index]}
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

  {#if action}
    <div class="mx-2 my-0.5 h-px bg-border" role="separator" aria-orientation="horizontal"></div>
    <div class="relative">
      <button
        type="button"
        bind:this={actionButton}
        aria-label={action.name}
        aria-current={actionActive ? 'true' : undefined}
        aria-describedby={hinted === -1 ? `${tooltipId}-action` : undefined}
        class={[
          'flex size-10 items-center justify-center rounded-full transition-colors duration-150 motion-reduce:transition-none',
          actionActive ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-background hover:text-foreground',
        ]}
        onclick={action.onclick}
        onmouseenter={() => (hinted = -1)}
        onmousemove={() => (hinted = -1)}
        onmouseleave={() => (hinted = null)}
        onfocus={() => (hinted = -1)}
        onblur={() => (hinted = null)}
      >
        <action.icon aria-hidden="true" class="size-5" />
      </button>
      {#if hinted === -1}
        <Tooltip id={`${tooltipId}-action`} text={action.name} />
      {/if}
    </div>
  {/if}
</nav>