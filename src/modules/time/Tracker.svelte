<script lang="ts">
  import { onMount } from 'svelte';
  import { Button } from '$lib/components/ui/button/index.js';
  import { errorMessage } from '../../lib/errors';
  import TimeblockModal from './TimeblockModal.svelte';
  import TopBar from './TopBar.svelte';
  import WeekCalendar from './WeekCalendar.svelte';
  import WeekList from './WeekList.svelte';
  import WeekNavigator from './WeekNavigator.svelte';
  import { addDays, formatClock, minutesOfDay } from './format';
  import { draftFor, liveRange, mondayOf } from './calendar';
  import {
    addActivity,
    addClient,
    addTimeblock,
    deleteActivity,
    deleteClient,
    deleteTimeblock,
    pauseTimer,
    startTimer,
    stopTimer,
    updateTimeblock,
    updateTimer,
    listActivities,
    listClients,
    listTimeblocks,
    timerState,
    type Activity,
    type Client,
    type Timeblock,
    type TimeblockInput,
    type TimerRun,
  } from './api';
  import type { SubFeature } from '../types';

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
  // The live run, the seconds it has run, and the minute of the day it is at.
  // The seconds and the minute move on from here, and stop with a paused run.
  let timer = $state<TimerRun | null>(null);
  let ran = $state(0);
  let minute = $state(0);
  // The week on screen is its Monday, and today comes from the backend, so a
  // run that moves the date moves the calendar with it.
  let monday = $state('');
  let today = $state('');
  let view = $state<'calendar' | 'list'>('calendar');
  // The block the modal is open on, or an unsaved draft, or nothing.
  let editing = $state<Timeblock | null>(null);
  let draft = $state<{ date: string; start: string; end: string } | null>(null);

  const clock = $derived(formatClock(ran));
  const running = $derived(timer !== null && !timer.paused);
  // True when the week on screen is the one today falls in. The scroll to the
  // last whole hour happens only on this week's calendar.
  const thisWeek = $derived(today !== '' && monday === mondayOf(today));
  // The run on the calendar, which is not stored until it is stopped.
  const live = $derived(timer ? { date: timer.date, ...liveRange(ran, minute), description } : null);

  // One interval carries the counter and the live block while a run goes, and
  // the effect that made it clears it when the screen closes.
  $effect(() => {
    if (!timer || timer.paused) return;
    const id = setInterval(() => {
      ran += 1;
      minute = minutesOfDay();
    }, 1000);
    return () => clearInterval(id);
  });

  // The week and the lists reload after every change. A reload never clears a
  // message: each change clears it when it succeeds and leaves it alone when it
  // is refused, so a message cannot be wiped by a reload still on its way.
  async function reload() {
    try {
      const state = await timerState();
      today = state.today;
      // A run that was already going when the screen opened brings its fields
      // with it. A later reload leaves them alone, so it cannot undo what is
      // being typed.
      if (state.timer && !timer) {
        description = state.timer.description;
        clientId = state.timer.client_id;
        activityId = state.timer.activity_id;
      }
      timer = state.timer;
      if (timer) {
        ran = timer.seconds;
        minute = minutesOfDay();
      }
      if (!monday) monday = mondayOf(today);
      [clients, activities, timeblocks] = await Promise.all([
        listClients(),
        listActivities(),
        listTimeblocks(monday, addDays(monday, 6)),
      ]);
    } catch (e) {
      error = errorMessage(e);
    }
  }

  // Adding or deleting a client or an activity reloads the lists, because a
  // delete takes the timeblocks with it. An add answers with what it created,
  // so the picker can select it.
  async function change<T>(action: () => Promise<T>): Promise<T> {
    const created = await action();
    error = '';
    await reload();
    return created;
  }

  // Everything a run needs before it starts, named when something is missing, the
  // way the backend names it.
  const missing = $derived.by(() => {
    const out: string[] = [];
    if (description.trim() === '') out.push('a description');
    if (clientId === '') out.push('a client');
    if (activityId === '') out.push('an activity');
    return out;
  });

  function missingMessage(names: string[]): string {
    const list = names.length === 1 ? names[0] : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;
    return `The timer needs ${list}.`;
  }

  // A run keeps its fields, so a change to the top bar's fields is a change to
  // the run. The start is only sent when the calendar moves it.
  async function commit(start?: string | null) {
    if (!timer) return;
    const fields = {
      description: description.trim(),
      client_id: clientId as number,
      activity_id: activityId as number,
      ...(start === undefined ? {} : { start }),
    };
    await apply(() => updateTimer(fields));
  }

  // A run reports back what it is doing, and the screen counts on from that.
  async function apply(action: () => Promise<TimerRun>) {
    try {
      const run = await action();
      timer = run;
      ran = run.seconds;
      minute = minutesOfDay();
      error = '';
    } catch (e) {
      error = errorMessage(e);
    }
  }

  async function start() {
    if (missing.length > 0) {
      error = missingMessage(missing);
      return;
    }
    await apply(() =>
      startTimer({ description: description.trim(), client_id: clientId as number, activity_id: activityId as number }),
    );
  }

  async function pause() {
    await apply(() => pauseTimer());
  }

  // Stopping saves the run's timeblocks, which the week shows straight away. The
  // top bar keeps its fields, ready for the next run.
  async function stop() {
    try {
      await stopTimer();
      timer = null;
      ran = 0;
      minute = 0;
      error = '';
    } catch (e) {
      error = errorMessage(e);
      return;
    }
    await reload();
  }

  // A click on an empty slot makes a draft and opens the modal on it. Nothing
  // is stored until Update saves it, and cancelling leaves nothing behind.
  function onslot(date: string, minutes: number) {
    draft = { date, ...draftFor(minutes) };
    editing = null;
  }

  // A drag over the empty slots draws a block of the length dragged, which the
  // modal takes over in the same way a click does.
  function ondraw(date: string, start: string, end: string) {
    draft = { date, start, end };
    editing = null;
  }

  // A drag on an edge saves the block's new times. A refusal says so and leaves
  // the block where it was, which the reload after it puts back on screen.
  async function resizeBlock(block: Timeblock, start: string, end: string) {
    const input: TimeblockInput = {
      client_id: block.client_id,
      activity_id: block.activity_id,
      date: block.date,
      start,
      end,
      description: block.description,
    };
    try {
      await updateTimeblock(block.id, input);
      error = '';
      await reload();
    } catch (e) {
      error = errorMessage(e);
      // The reload is what puts a refused block back on its stored times.
      await reload();
    }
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
    <p role="alert" class="text-sm text-destructive">{error}</p>
  {/if}

  <TopBar
    {description}
    {clients}
    {activities}
    {clientId}
    {activityId}
    {running}
    hasTimer={timer !== null}
    {clock}
    ondescription={(value) => (description = value)}
    oncommit={() => commit()}
    onchooseclient={(id) => {
      clientId = id;
      commit();
    }}
    onchooseactivity={(id) => {
      activityId = id;
      commit();
    }}
    onstart={() => (running ? pause() : start())}
    onstop={stop}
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
              <WeekCalendar
                {monday}
                {timeblocks}
                {thisWeek}
                {draft}
                {live}
                {onblock}
                {onslot}
                {ondraw}
                onresize={resizeBlock}
                onlivestart={(start) => commit(start)}
              />
            {:else}
              <WeekList {timeblocks} {onblock} />
            {/if}
          </div>
          <div role="group" aria-label="View" class="flex shrink-0 flex-col gap-1">
            <Button
              variant="ghost"
              size="xs"
              aria-label="Calendar view"
              aria-pressed={view === 'calendar'}
              title="Calendar view"
              class="px-2 text-xs {view === 'calendar' ? 'bg-card font-medium' : 'text-muted-foreground'}"
              onclick={() => (view = 'calendar')}
            >
              Week
            </Button>
            <Button
              variant="ghost"
              size="xs"
              aria-label="List view"
              aria-pressed={view === 'list'}
              title="List view"
              class="px-2 text-xs {view === 'list' ? 'bg-card font-medium' : 'text-muted-foreground'}"
              onclick={() => (view = 'list')}
            >
              List
            </Button>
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
    startingDescription={description}
    startingClientId={clientId}
    startingActivityId={activityId}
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
