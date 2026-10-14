<script lang="ts">
  import { onMount } from 'svelte';
  import { errorMessage } from '../../lib/errors';
  import ClientsActivitiesPanel from './ClientsActivitiesPanel.svelte';
  import TimeblockForm from './TimeblockForm.svelte';
  import WeekCalendar from './WeekCalendar.svelte';
  import WeekList from './WeekList.svelte';
  import WeekNavigator from './WeekNavigator.svelte';
  import { addDays } from './format';
  import { mondayOf } from './calendar';
  import {
    listActivities,
    listClients,
    listTimeblocks,
    timerState,
    type Activity,
    type Client,
    type Timeblock,
  } from './api';
  import type { SubFeature } from '../types';

  let { subFeature }: { subFeature: SubFeature } = $props();

  // Tracker owns the lists, so everything on this screen reads the same ones.
  let clients = $state<Client[]>([]);
  let activities = $state<Activity[]>([]);
  let timeblocks = $state<Timeblock[]>([]);
  let error = $state('');
  // The week on screen is its Monday, and today comes from the backend, so a
  // run that moves the date moves the calendar with it.
  let monday = $state('');
  let today = $state('');
  let view = $state<'calendar' | 'list'>('calendar');

  async function reload() {
    try {
      const state = await timerState();
      today = state.today;
      if (!monday) monday = mondayOf(today);
      [clients, activities, timeblocks] = await Promise.all([
        listClients(),
        listActivities(),
        listTimeblocks(monday, addDays(monday, 6)),
      ]);
      error = '';
    } catch (e) {
      error = errorMessage(e);
    }
  }

  onMount(reload);
</script>

<div class="mx-auto flex h-full max-w-5xl flex-col gap-5 pt-6">
  <h2 class="text-xl font-semibold">{subFeature.name}</h2>

  {#if error}
    <p role="alert" class="text-sm text-red-500">{error}</p>
  {/if}

  <div class="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)_16rem] gap-6">
    <div class="flex min-h-0 flex-col gap-5">
      <TimeblockForm {clients} {activities} onsaved={reload} />
      {#if monday}
        <WeekNavigator
          {monday}
          {today}
          onchange={(next) => {
            monday = next;
            reload();
          }}
        />
        <div class="flex min-h-0 flex-1 gap-4">
          <div class="flex min-h-0 flex-1 flex-col">
            {#if view === 'calendar'}
              <WeekCalendar {monday} {timeblocks} onblock={() => {}} onslot={() => {}} />
            {:else}
              <WeekList {timeblocks} onblock={() => {}} />
            {/if}
          </div>
          <div role="group" aria-label="View" class="flex shrink-0 flex-col gap-1">
            <button
              type="button"
              aria-label="Calendar view"
              aria-pressed={view === 'calendar'}
              title="Calendar view"
              class="rounded-md px-2 py-1 text-xs {view === 'calendar' ? 'bg-card font-medium' : 'text-dim hover:bg-card'}"
              onclick={() => (view = 'calendar')}
            >
              Week
            </button>
            <button
              type="button"
              aria-label="List view"
              aria-pressed={view === 'list'}
              title="List view"
              class="rounded-md px-2 py-1 text-xs {view === 'list' ? 'bg-card font-medium' : 'text-dim hover:bg-card'}"
              onclick={() => (view = 'list')}
            >
              List
            </button>
          </div>
        </div>
      {/if}
    </div>
    <div class="min-h-0 overflow-y-auto pb-2">
      <ClientsActivitiesPanel {clients} {activities} onchange={reload} />
    </div>
  </div>
</div>
