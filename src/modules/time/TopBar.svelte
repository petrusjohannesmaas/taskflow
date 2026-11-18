<script lang="ts">
  import { Button } from '$lib/components/ui/button/index.js';
  import { Input } from '$lib/components/ui/input/index.js';
  import { fieldBoxClass } from '../../lib/field';
  import Picker, { type PickerItem } from './Picker.svelte';
  import type { Activity, Client } from './api';

  // The description and the two pickers the timer works from, with its counter
  // and its buttons. Tracker owns the values and the run, because the modal and
  // the calendar read them too.
  let {
    description,
    clients,
    activities,
    clientId,
    activityId,
    running,
    hasTimer,
    clock,
    ondescription,
    oncommit,
    onchooseclient,
    onchooseactivity,
    onstart,
    onstop,
    onaddclient,
    onaddactivity,
    ondeleteclient,
    ondeleteactivity,
  }: {
    description: string;
    clients: Client[];
    activities: Activity[];
    clientId: number | '';
    activityId: number | '';
    // Whether a run is going, whether a run exists at all, going or paused, and
    // what its counter reads as HH:MM:SS.
    running: boolean;
    hasTimer: boolean;
    clock: string;
    ondescription: (value: string) => void;
    // The fields are settled, which is when a run that is holding them is told.
    oncommit: () => void;
    onchooseclient: (id: number | '') => void;
    onchooseactivity: (id: number | '') => void;
    onstart: () => void;
    onstop: () => void;
    onaddclient: (name: string) => Promise<Client>;
    onaddactivity: (name: string) => Promise<Activity>;
    ondeleteclient: (id: number) => Promise<void>;
    ondeleteactivity: (id: number) => Promise<void>;
  } = $props();

  const byId = (items: PickerItem[], id: number | ''): PickerItem | null => items.find((item) => item.id === id) ?? null;
  const chosenClient = $derived(byId(clients, clientId));
  const chosenActivity = $derived(byId(activities, activityId));

  const count = (n: number) => `${n} ${n === 1 ? 'timeblock' : 'timeblocks'}`;
</script>

<div class="flex flex-wrap items-end gap-3" data-testid="tracker-top-bar">
  <div class="flex min-w-48 flex-1 flex-col gap-1">
    <span class="text-xs text-muted-foreground">What are you working on?</span>
    <Input
      class="w-full"
      aria-label="What are you working on?"
      placeholder="What are you working on?"
      value={description}
      oninput={(event) => ondescription(event.currentTarget.value)}
      onchange={oncommit}
    />
  </div>

  <div class="flex min-w-40 flex-1 flex-col gap-1">
    <span class="text-xs text-muted-foreground">Activity</span>
    <Picker
      label="Activity"
      listLabel="Activities"
      fieldLabel="New activity"
      addLabel="Add activity"
      emptyLabel="No activities yet."
      items={activities}
      chosen={chosenActivity}
      onadd={onaddactivity}
      onchoose={(item) => onchooseactivity(item?.id ?? '')}
      ondelete={ondeleteactivity}
      confirmTitle={(item) => `Delete activity "${item.name}"?`}
    >
      {#snippet confirmBody(item)}
        <p>This also deletes its {count(item.timeblocks)}.</p>
      {/snippet}
    </Picker>
  </div>

  <div class="flex min-w-40 flex-1 flex-col gap-1">
    <span class="text-xs text-muted-foreground">Client</span>
    <Picker
      label="Client"
      listLabel="Clients"
      fieldLabel="New client"
      addLabel="Add client"
      emptyLabel="No clients yet."
      items={clients}
      chosen={chosenClient}
      onadd={onaddclient}
      onchoose={(item) => onchooseclient(item?.id ?? '')}
      ondelete={ondeleteclient}
      confirmTitle={(item) => `Delete client "${item.name}"?`}
    >
      {#snippet confirmBody(item)}
        <p>
          This deletes the client, its {count(item.timeblocks)}, and the Time folder ~/Documents/Work/{item.name}/Time/ with
          everything in it, including saved CSV files.
        </p>
        <p>The rest of ~/Documents/Work/{item.name}/ stays in place.</p>
      {/snippet}
    </Picker>
  </div>

  <div class="flex shrink-0 items-end gap-2">
    <div class="flex flex-col gap-1">
      <span class="text-xs text-muted-foreground">Timer</span>
      <div
        role="timer"
        aria-label="Timer"
        class="{fieldBoxClass} flex w-28 items-center justify-center font-mono text-sm tabular-nums"
      >
        {clock}
      </div>
    </div>
    <Button size="lg" class="px-4" onclick={onstart}>
      {running ? 'Pause' : 'Start'}
    </Button>
    <Button size="lg" variant="secondary" class="px-4" disabled={!hasTimer} onclick={onstop}>
      Stop
    </Button>
  </div>
</div>
