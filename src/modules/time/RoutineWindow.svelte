<script lang="ts">
  import Check from '@lucide/svelte/icons/check';
  import X from '@lucide/svelte/icons/x';
  import type { RoutineItem, RoutineState, RoutineWindow } from './api';

  let {
    window,
    busy = false,
    onstate,
  }: {
    window: RoutineWindow;
    busy?: boolean;
    onstate: (item: RoutineItem, state: RoutineState) => void;
  } = $props();

  const headingId = $props.id();

  // Pressing the button of the state an item already has sets it open again.
  const choose = (item: RoutineItem, state: 'ticked' | 'crossed') => onstate(item, item.state === state ? 'open' : state);
</script>

<section aria-labelledby={headingId} data-window={window.key} class="flex flex-col gap-2 rounded-lg border border-border bg-card p-4">
  <h3 id={headingId} class="text-sm font-medium text-dim">{window.name}</h3>
  {#if window.items.length > 0}
    <ul class="flex flex-col gap-1">
      {#each window.items as item (item.id)}
        <li class="flex items-center gap-2 text-sm">
          <span class="min-w-0 flex-1 break-words {item.state === 'crossed' ? 'text-dim line-through' : ''}">{item.title}</span>
          <button
            type="button"
            aria-label="Tick {item.title}"
            aria-pressed={item.state === 'ticked'}
            title="Tick"
            class="flex size-7 items-center justify-center rounded-md border border-border {item.state === 'ticked' ? 'btn-primary' : 'text-dim hover:bg-window'}"
            disabled={busy}
            onclick={() => choose(item, 'ticked')}
          >
            <Check aria-hidden="true" class="size-4" />
          </button>
          <button
            type="button"
            aria-label="Cross out {item.title}"
            aria-pressed={item.state === 'crossed'}
            title="Cross out"
            class="flex size-7 items-center justify-center rounded-md border border-border {item.state === 'crossed' ? 'btn-primary' : 'text-dim hover:bg-window'}"
            disabled={busy}
            onclick={() => choose(item, 'crossed')}
          >
            <X aria-hidden="true" class="size-4" />
          </button>
        </li>
      {/each}
    </ul>
  {/if}
</section>
