<script lang="ts">
  import { onMount } from 'svelte';
  import ChevronLeft from '@lucide/svelte/icons/chevron-left';
  import ChevronRight from '@lucide/svelte/icons/chevron-right';
  import { errorMessage } from '../../lib/errors';
  import RoutineWindow from './RoutineWindow.svelte';
  import { routineDay, setRoutineState, type RoutineDay, type RoutineItem, type RoutineState } from './api';
  import { addDays, longDate } from './format';
  import type { SubFeature } from '../types';

  let { subFeature }: { subFeature: SubFeature } = $props();

  // The day on screen. It stays as it was when a load fails.
  let day = $state<RoutineDay | null>(null);
  let error = $state('');
  let busy = $state(false);

  // Asks the backend for a day, or for today with no date. The backend says
  // which day today is, so this screen has no clock of its own.
  async function show(date: string | null) {
    try {
      day = await routineDay(date);
      error = '';
    } catch (e) {
      error = errorMessage(e);
    }
  }

  async function setState(item: RoutineItem, state: RoutineState) {
    if (busy || !day) return;
    busy = true;
    try {
      await setRoutineState(item.id, day.date, state);
      await show(day.date);
    } catch (e) {
      error = errorMessage(e);
    } finally {
      busy = false;
    }
  }

  onMount(() => show(null));
</script>

<div class="mx-auto flex h-full max-w-3xl flex-col gap-5 pt-6">
  <h2 class="text-xl font-semibold">{subFeature.name}</h2>

  {#if error}
    <p role="alert" class="text-sm text-red-500">{error}</p>
  {/if}

  {#if day}
    {@const shown = day}
    <div class="flex items-center gap-2">
      <button
        type="button"
        aria-label="Previous day"
        title="Previous day"
        class="rounded-md p-1.5 text-dim hover:bg-card hover:text-window-fg"
        onclick={() => show(addDays(shown.date, -1))}
      >
        <ChevronLeft aria-hidden="true" class="size-5" />
      </button>
      <p data-testid="routine-date" class="min-w-0 flex-1 text-center font-medium">{longDate(shown.date)}</p>
      <button
        type="button"
        aria-label="Next day"
        title="Next day"
        class="rounded-md p-1.5 text-dim hover:bg-card hover:text-window-fg"
        onclick={() => show(addDays(shown.date, 1))}
      >
        <ChevronRight aria-hidden="true" class="size-5" />
      </button>
      <button type="button" class="rounded-md bg-card px-3 py-1.5 text-sm" onclick={() => show(null)}>Today</button>
    </div>

    {#if shown.weekend}
      <p class="pt-6 text-center text-dim">It's weekend, enjoy your family time.</p>
    {:else}
      <div class="flex min-h-0 flex-col gap-3 overflow-y-auto pb-2">
        {#each shown.windows as window (window.key)}
          <RoutineWindow {window} {busy} onstate={setState} />
        {/each}
      </div>
    {/if}
  {/if}
</div>
