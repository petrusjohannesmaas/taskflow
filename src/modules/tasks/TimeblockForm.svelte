<script lang="ts">
  import { errorMessage } from '../../lib/errors';
  import { addTimeblock, updateTimeblock, type Activity, type Client, type Timeblock } from './api';
  import { todayIso } from './format';

  // With a `timeblock` the form edits it. A `labelPrefix` such as "Edit " keeps
  // the field names apart when a row's form is open next to the add form.
  let {
    clients,
    activities,
    timeblock,
    labelPrefix = '',
    onsaved,
    oncancel,
  }: {
    clients: Client[];
    activities: Activity[];
    timeblock?: Timeblock;
    labelPrefix?: string;
    onsaved: () => void;
    oncancel?: () => void;
  } = $props();

  // The form starts from the timeblock being edited, and keeps its own copy after that.
  // svelte-ignore state_referenced_locally
  let date = $state(timeblock?.date ?? todayIso());
  // svelte-ignore state_referenced_locally
  let start = $state(timeblock?.start ?? '');
  // svelte-ignore state_referenced_locally
  let end = $state(timeblock?.end ?? '');
  // svelte-ignore state_referenced_locally
  let activityId = $state<number | ''>(timeblock?.activity_id ?? '');
  // svelte-ignore state_referenced_locally
  let clientId = $state<number | ''>(timeblock?.client_id ?? '');
  // svelte-ignore state_referenced_locally
  let description = $state(timeblock?.description ?? '');
  let error = $state('');
  let busy = $state(false);

  const missing = $derived(
    clients.length === 0 && activities.length === 0
      ? 'a client and an activity'
      : clients.length === 0
        ? 'a client'
        : activities.length === 0
          ? 'an activity'
          : '',
  );

  async function submit(event: SubmitEvent) {
    event.preventDefault();
    if (busy) return;
    if (clientId === '' || activityId === '') {
      error = 'Choose a client and an activity.';
      return;
    }
    const input = {
      client_id: clientId,
      activity_id: activityId,
      date,
      start: start.trim(),
      end: end.trim(),
      description: description.trim(),
    };
    busy = true;
    error = '';
    try {
      if (timeblock) await updateTimeblock(timeblock.id, input);
      else await addTimeblock(input);
      // The next block usually has the same date, client and activity.
      if (!timeblock) {
        start = '';
        end = '';
        description = '';
      }
      onsaved();
    } catch (e) {
      error = errorMessage(e);
    } finally {
      busy = false;
    }
  }
</script>

{#if missing}
  <p class="rounded-lg border border-border bg-card p-4 text-sm text-dim">Add {missing} first, in the panel next to this form.</p>
{:else}
  <form class="flex flex-col gap-3" onsubmit={submit}>
    <div class="flex flex-wrap gap-3">
      <div class="flex flex-col gap-1">
        <span class="text-xs text-dim">Date</span>
        <input type="date" class="input" aria-label="{labelPrefix}Date" bind:value={date} />
      </div>
      <div class="flex flex-col gap-1">
        <span class="text-xs text-dim">Start</span>
        <input class="input w-24" aria-label="{labelPrefix}Start" placeholder="HH:MM" inputmode="numeric" maxlength="5" bind:value={start} />
      </div>
      <div class="flex flex-col gap-1">
        <span class="text-xs text-dim">End</span>
        <input class="input w-24" aria-label="{labelPrefix}End" placeholder="HH:MM" inputmode="numeric" maxlength="5" bind:value={end} />
      </div>
    </div>
    <div class="flex flex-wrap gap-3">
      <div class="flex min-w-40 flex-1 flex-col gap-1">
        <span class="text-xs text-dim">Activity</span>
        <select class="input" aria-label="{labelPrefix}Activity" bind:value={activityId}>
          <option value="" disabled>Choose an activity</option>
          {#each activities as activity (activity.id)}
            <option value={activity.id}>{activity.name}</option>
          {/each}
        </select>
      </div>
      <div class="flex min-w-40 flex-1 flex-col gap-1">
        <span class="text-xs text-dim">Client</span>
        <select class="input" aria-label="{labelPrefix}Client" bind:value={clientId}>
          <option value="" disabled>Choose a client</option>
          {#each clients as client (client.id)}
            <option value={client.id}>{client.name}</option>
          {/each}
        </select>
      </div>
    </div>
    <div class="flex flex-col gap-1">
      <span class="text-xs text-dim">Description</span>
      <input class="input" aria-label="{labelPrefix}Description" bind:value={description} />
    </div>
    {#if error}
      <p role="alert" class="text-sm text-red-500">{error}</p>
    {/if}
    <div class="flex gap-2">
      <button type="submit" class="btn-primary rounded-md px-4 py-1.5 text-sm disabled:opacity-50" disabled={busy}>
        {timeblock ? 'Save' : 'Add timeblock'}
      </button>
      {#if oncancel}
        <button type="button" class="rounded-md bg-window px-4 py-1.5 text-sm" onclick={oncancel}>Cancel</button>
      {/if}
    </div>
  </form>
{/if}
