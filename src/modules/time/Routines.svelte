<script lang="ts">
  import { onMount } from 'svelte';
  import ChevronLeft from '@lucide/svelte/icons/chevron-left';
  import ChevronRight from '@lucide/svelte/icons/chevron-right';
  import { Button } from '$lib/components/ui/button/index.js';
  import { errorMessage } from '../../lib/errors';
  import RoutineWindow from './RoutineWindow.svelte';
  import {
    addRoutineItem,
    removeRoutineItem,
    renameRoutineItem,
    routineDay,
    setRoutineState,
    type RoutineDay,
    type RoutineItem,
    type RoutineState,
  } from './api';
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

  // Runs one change, then reloads the day on screen. A refusal rejects, so the
  // caller can show it and keep what the owner typed.
  async function run(action: () => Promise<unknown>) {
    if (busy || !day) throw new Error('Another change is still saving.');
    busy = true;
    try {
      await action();
      await show(day.date);
    } finally {
      busy = false;
    }
  }

  async function setState(item: RoutineItem, state: RoutineState) {
    const date = day?.date;
    if (!date) return;
    try {
      await run(() => setRoutineState(item.id, date, state));
    } catch (e) {
      error = errorMessage(e);
    }
  }

  onMount(() => show(null));
</script>

<div class="mx-auto flex h-full max-w-3xl flex-col gap-5 pt-6">
  <h2 class="text-xl font-semibold">{subFeature.name}</h2>

  {#if error}
    <p role="alert" class="text-sm text-destructive">{error}</p>
  {/if}

  {#if day}
    {@const shown = day}
    <!-- A change made on a past day would start today and not show there. -->
    {@const editable = shown.date >= shown.today}
    <div class="flex items-center gap-2">
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label="Previous day"
        title="Previous day"
        class="text-muted-foreground hover:text-foreground"
        onclick={() => show(addDays(shown.date, -1))}
      >
        <ChevronLeft aria-hidden="true" class="size-5" />
      </Button>
      <p data-testid="routine-date" class="min-w-0 flex-1 text-center font-medium">{longDate(shown.date)}</p>
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label="Next day"
        title="Next day"
        class="text-muted-foreground hover:text-foreground"
        onclick={() => show(addDays(shown.date, 1))}
      >
        <ChevronRight aria-hidden="true" class="size-5" />
      </Button>
      <Button variant="secondary" size="sm" onclick={() => show(null)}>Today</Button>
    </div>

    {#if shown.weekend}
      <p class="pt-6 text-center text-muted-foreground">It's weekend, enjoy your family time.</p>
    {:else}
      {#if !editable}
        <p class="text-center text-sm text-muted-foreground">Checklist changes start today. Go to today to change them.</p>
      {/if}
      <div class="flex min-h-0 flex-col gap-3 overflow-y-auto pb-2">
        {#each shown.windows as window (window.key)}
          <RoutineWindow
            {window}
            {busy}
            canEdit={editable}
            onstate={setState}
            onadd={(slot, title) => run(() => addRoutineItem(slot, title))}
            onrename={(item, title) => run(() => renameRoutineItem(item.id, title))}
            onremove={(item) => run(() => removeRoutineItem(item.id))}
          />
        {/each}
      </div>
    {/if}
  {/if}
</div>
