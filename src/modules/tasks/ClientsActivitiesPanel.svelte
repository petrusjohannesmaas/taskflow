<script lang="ts">
  import Trash2 from '@lucide/svelte/icons/trash-2';
  import ConfirmDialog from '../../components/ConfirmDialog.svelte';
  import { errorMessage } from '../../lib/errors';
  import { addActivity, addClient, deleteActivity, deleteClient, type Activity, type Client } from './api';

  let {
    clients,
    activities,
    onchange,
  }: { clients: Client[]; activities: Activity[]; onchange: () => void } = $props();

  let clientName = $state('');
  let activityName = $state('');
  let clientError = $state('');
  let activityError = $state('');
  let busy = $state(false);
  // What the open confirmation will delete, or nothing.
  let deleting = $state<{ kind: 'client'; item: Client } | { kind: 'activity'; item: Activity } | null>(null);

  const count = (n: number) => `${n} ${n === 1 ? 'timeblock' : 'timeblocks'}`;

  // Runs one change. A refusal shows the command's message as it is and leaves
  // the field alone. A success tells Tracker to reload the lists.
  async function run(action: () => Promise<unknown>, fail: (message: string) => void): Promise<boolean> {
    if (busy) return false;
    busy = true;
    try {
      await action();
      onchange();
      return true;
    } catch (e) {
      fail(errorMessage(e));
      return false;
    } finally {
      busy = false;
    }
  }

  async function submitClient(event: SubmitEvent) {
    event.preventDefault();
    clientError = '';
    if (await run(() => addClient(clientName), (m) => (clientError = m))) clientName = '';
  }

  async function submitActivity(event: SubmitEvent) {
    event.preventDefault();
    activityError = '';
    if (await run(() => addActivity(activityName), (m) => (activityError = m))) activityName = '';
  }

  async function confirmDelete() {
    const target = deleting;
    deleting = null;
    if (!target) return;
    if (target.kind === 'client') {
      clientError = '';
      await run(() => deleteClient(target.item.id), (m) => (clientError = m));
    } else {
      activityError = '';
      await run(() => deleteActivity(target.item.id), (m) => (activityError = m));
    }
  }
</script>

<div class="flex flex-col gap-6">
  <section aria-labelledby="clients-heading" class="flex flex-col gap-3">
    <h3 id="clients-heading" class="text-sm font-medium text-dim">Clients</h3>
    <form class="flex gap-2" onsubmit={submitClient}>
      <input class="input min-w-0 flex-1" aria-label="New client" placeholder="New client" bind:value={clientName} />
      <button type="submit" class="btn-primary rounded-md px-3 py-1.5 text-sm disabled:opacity-50" disabled={busy}>Add client</button>
    </form>
    {#if clientError}
      <p role="alert" class="text-sm text-red-500">{clientError}</p>
    {/if}
    {#if clients.length === 0}
      <p class="text-sm text-dim">No clients yet.</p>
    {:else}
      <ul class="flex flex-col gap-1">
        {#each clients as client (client.id)}
          <li class="flex items-center justify-between gap-2 rounded-md bg-card px-3 py-1.5 text-sm">
            <span class="min-w-0 break-words">{client.name}</span>
            <button
              type="button"
              aria-label="Delete client {client.name}"
              title="Delete"
              class="rounded-md p-1 text-dim hover:bg-window hover:text-red-500"
              disabled={busy}
              onclick={() => (deleting = { kind: 'client', item: client })}
            >
              <Trash2 aria-hidden="true" class="size-4" />
            </button>
          </li>
        {/each}
      </ul>
    {/if}
  </section>

  <section aria-labelledby="activities-heading" class="flex flex-col gap-3">
    <h3 id="activities-heading" class="text-sm font-medium text-dim">Activities</h3>
    <form class="flex gap-2" onsubmit={submitActivity}>
      <input class="input min-w-0 flex-1" aria-label="New activity" placeholder="New activity" bind:value={activityName} />
      <button type="submit" class="btn-primary rounded-md px-3 py-1.5 text-sm disabled:opacity-50" disabled={busy}>Add activity</button>
    </form>
    {#if activityError}
      <p role="alert" class="text-sm text-red-500">{activityError}</p>
    {/if}
    {#if activities.length === 0}
      <p class="text-sm text-dim">No activities yet.</p>
    {:else}
      <ul class="flex flex-col gap-1">
        {#each activities as activity (activity.id)}
          <li class="flex items-center justify-between gap-2 rounded-md bg-card px-3 py-1.5 text-sm">
            <span class="min-w-0 break-words">{activity.name}</span>
            <button
              type="button"
              aria-label="Delete activity {activity.name}"
              title="Delete"
              class="rounded-md p-1 text-dim hover:bg-window hover:text-red-500"
              disabled={busy}
              onclick={() => (deleting = { kind: 'activity', item: activity })}
            >
              <Trash2 aria-hidden="true" class="size-4" />
            </button>
          </li>
        {/each}
      </ul>
    {/if}
  </section>
</div>

{#if deleting?.kind === 'client'}
  {@const client = deleting.item}
  <ConfirmDialog title={`Delete client "${client.name}"?`} confirmLabel="Delete" onconfirm={confirmDelete} oncancel={() => (deleting = null)}>
    <p>
      This deletes the client, its {count(client.timeblocks)}, and the Time folder ~/Documents/Work/{client.name}/Time/ with
      everything in it, including saved CSV files.
    </p>
    <p>The rest of ~/Documents/Work/{client.name}/ stays in place.</p>
  </ConfirmDialog>
{:else if deleting?.kind === 'activity'}
  {@const activity = deleting.item}
  <ConfirmDialog title={`Delete activity "${activity.name}"?`} confirmLabel="Delete" onconfirm={confirmDelete} oncancel={() => (deleting = null)}>
    <p>This also deletes its {count(activity.timeblocks)}.</p>
  </ConfirmDialog>
{/if}
