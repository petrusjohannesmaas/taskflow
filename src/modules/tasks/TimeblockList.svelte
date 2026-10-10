<script lang="ts">
  import Pencil from '@lucide/svelte/icons/pencil';
  import Trash2 from '@lucide/svelte/icons/trash-2';
  import ConfirmDialog from '../../components/ConfirmDialog.svelte';
  import { errorMessage } from '../../lib/errors';
  import { deleteTimeblock, type Activity, type Client, type Timeblock } from './api';
  import { formatDuration, minutesBetween } from './format';
  import TimeblockForm from './TimeblockForm.svelte';

  // The timeblocks arrive newest first, and the list keeps that order.
  let {
    timeblocks,
    clients,
    activities,
    onchange,
  }: { timeblocks: Timeblock[]; clients: Client[]; activities: Activity[]; onchange: () => void } = $props();

  let editingId = $state<number | null>(null);
  let deleting = $state<Timeblock | null>(null);
  let error = $state('');

  async function confirmDelete() {
    const target = deleting;
    deleting = null;
    if (!target) return;
    error = '';
    try {
      await deleteTimeblock(target.id);
      onchange();
    } catch (e) {
      error = errorMessage(e);
    }
  }
</script>

{#if error}
  <p role="alert" class="pb-2 text-sm text-red-500">{error}</p>
{/if}

{#if timeblocks.length === 0}
  <p class="text-sm text-dim">No timeblocks yet.</p>
{:else}
  <ul aria-label="Timeblocks" class="flex flex-col gap-2">
    {#each timeblocks as block (block.id)}
      <li class="rounded-lg border border-border bg-card p-3">
        {#if editingId === block.id}
          <TimeblockForm
            {clients}
            {activities}
            timeblock={block}
            labelPrefix="Edit "
            onsaved={() => {
              editingId = null;
              onchange();
            }}
            oncancel={() => (editingId = null)}
          />
        {:else}
          <div class="flex items-start gap-3">
            <div class="min-w-0 flex-1">
              <p class="text-sm">
                <span class="font-medium">{block.date}</span>
                <span>{block.start} to {block.end}</span>
                <span class="text-accent">{formatDuration(minutesBetween(block.start, block.end))}</span>
              </p>
              <p class="text-sm text-dim">
                <span>{block.activity}</span>
                <span aria-hidden="true">for</span>
                <span>{block.client}</span>
              </p>
              {#if block.description}
                <p class="text-sm break-words">{block.description}</p>
              {/if}
            </div>
            <button
              type="button"
              aria-label="Edit timeblock {block.date} {block.start}"
              title="Edit"
              class="rounded-md p-1.5 text-dim hover:bg-window hover:text-window-fg"
              onclick={() => (editingId = block.id)}
            >
              <Pencil aria-hidden="true" class="size-4" />
            </button>
            <button
              type="button"
              aria-label="Delete timeblock {block.date} {block.start}"
              title="Delete"
              class="rounded-md p-1.5 text-dim hover:bg-window hover:text-red-500"
              onclick={() => (deleting = block)}
            >
              <Trash2 aria-hidden="true" class="size-4" />
            </button>
          </div>
        {/if}
      </li>
    {/each}
  </ul>
{/if}

{#if deleting}
  <ConfirmDialog
    title={`Delete the timeblock on ${deleting.date}?`}
    confirmLabel="Delete"
    onconfirm={confirmDelete}
    oncancel={() => (deleting = null)}
  >
    <p>{deleting.start} to {deleting.end}, {deleting.activity} for {deleting.client}. This cannot be undone.</p>
  </ConfirmDialog>
{/if}
