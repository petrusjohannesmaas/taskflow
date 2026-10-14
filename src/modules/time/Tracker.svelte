<script lang="ts">
  import { onMount } from 'svelte';
  import { errorMessage } from '../../lib/errors';
  import TimeblockModal from './TimeblockModal.svelte';
  import TopBar from './TopBar.svelte';
  import WeekCalendar from './WeekCalendar.svelte';
  import WeekList from './WeekList.svelte';
  import WeekNavigator from './WeekNavigator.svelte';
  import { addDays } from './format';
  import { draftFor, mondayOf } from './calendar';
  import {
    addActivity,
    addClient,
    addTimeblock,
    deleteActivity,
    deleteClient,
    deleteTimeblock,
    updateTimeblock,
    listActivities,
    listClients,
    listTimeblocks,
    timerState,
    type Activity,
    type Client,
    type Timeblock,
  } from './api';
  import type { SubFeature } from '../types';
  import type { TimeblockInput } from './api';

  let { subFeature }: { subFeature: SubFeature } = $props();

  // Tracker owns the lists, so everything on this screen reads the same ones.
  let clients = $state<Client[]>([]);
  let activities = $state<Activity[]>([]);
  let timeblocks = $state<Timeblock[]>([]);
  let error = $state('');
  // What the top bar is working on. The modal and the timer read it too.
  let description = $state('');
  let clientId = $state<number | ''>('');
  let activityId = $state<number | ''>('');
  // The week on screen is its Monday, and today comes from the backend, so a
  // run that moves the date moves the calendar with it.
  let monday = $state('');
  let today = $state('');
  let view = $state<'calendar' | 'list'>('calendar');
  // The block the modal is open on, or an unsaved draft, or nothing.
  let editing = $state<Timeblock | null>(null);
  let draft = $state<{ date: string; start: string; end: string } | null>(null);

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

  // Adding or deleting a client or an activity reloads the lists, because a
  // delete takes the timeblocks with it. An add answers with what it created,
  // so the picker can select it.
  async function change<T>(action: () => Promise<T>): Promise<T> {
    const created = await action();
    await reload();
    return created;
  }

  // A click on an empty slot makes a draft and opens the modal on it. Nothing
  // is stored until Update saves it, and cancelling leaves nothing behind.
  function onslot(date: string, minutes: number) {
    draft = { date, ...draftFor(minutes) };
    editing = null;
  }

  function onblock(block: Timeblock) {
    editing = block;
    draft = null;
  }

  function closeModal() {
    editing = null;
    draft = null;
  }

  async function addBlock(input: TimeblockInput) {
    const saved = await addTimeblock(input);
    await reload();
    return saved;
  }

  async function saveBlock(id: number, input: TimeblockInput) {
    const saved = await updateTimeblock(id, input);
    await reload();
    return saved;
  }

  onMount(reload);
</script>

<div class="mx-auto flex h-full max-w-5xl flex-col gap-5 pt-6">
  <h2 class="text-xl font-semibold">{subFeature.name}</h2>

  {#if error}
    <p role="alert" class="text-sm text-red-500">{error}</p>
  {/if}

  <TopBar
    {description}
    {clients}
    {activities}
    {clientId}
    {activityId}
    ondescription={(value) => (description = value)}
    onchooseclient={(id) => (clientId = id)}
    onchooseactivity={(id) => (activityId = id)}
    onaddclient={(name) => change(() => addClient(name))}
    onaddactivity={(name) => change(() => addActivity(name))}
    ondeleteclient={(id) => change(() => deleteClient(id))}
    ondeleteactivity={(id) => change(() => deleteActivity(id))}
  />

  <div class="grid min-h-0 flex-1 grid-cols-1 gap-6">
    <div class="flex min-h-0 flex-col gap-5">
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
              <WeekCalendar {monday} {timeblocks} {draft} {onblock} {onslot} />
            {:else}
              <WeekList {timeblocks} {onblock} />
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
  </div>
</div>

{#if editing || draft}
  <TimeblockModal
    timeblock={editing}
    {draft}
    {clients}
    {activities}
    {description}
    {clientId}
    {activityId}
    ondescription={(value) => (description = value)}
    onchooseclient={(id) => (clientId = id)}
    onchooseactivity={(id) => (activityId = id)}
    onadd={addBlock}
    onupdate={saveBlock}
    ondelete={async (id) => {
      await deleteTimeblock(id);
      await reload();
    }}
    onnewclient={(name) => change(() => addClient(name))}
    onnewactivity={(name) => change(() => addActivity(name))}
    oncancel={closeModal}
  />
{/if}
