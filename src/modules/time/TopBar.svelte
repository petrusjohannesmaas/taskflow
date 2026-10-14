<script lang="ts">
  import Picker, { type PickerItem } from './Picker.svelte';
  import type { Activity, Client } from './api';

  // The description and the two pickers the timer works from. Tracker owns the
  // values, because the modal and the timer read them too. The timer itself
  // arrives in a later sub-issue.
  let {
    description,
    clients,
    activities,
    clientId,
    activityId,
    ondescription,
    onchooseclient,
    onchooseactivity,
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
    ondescription: (value: string) => void;
    onchooseclient: (id: number | '') => void;
    onchooseactivity: (id: number | '') => void;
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

<div class="flex flex-wrap items-end gap-3">
  <div class="flex min-w-48 flex-1 flex-col gap-1">
    <span class="text-xs text-dim">What are you working on?</span>
    <input
      class="input w-full"
      aria-label="What are you working on?"
      placeholder="What are you working on?"
      value={description}
      oninput={(event) => ondescription(event.currentTarget.value)}
    />
  </div>

  <div class="flex min-w-40 flex-1 flex-col gap-1">
    <span class="text-xs text-dim">Activity</span>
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
    <span class="text-xs text-dim">Client</span>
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
</div>