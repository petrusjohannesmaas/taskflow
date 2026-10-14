<script lang="ts">
  import { onMount } from 'svelte';
  import Trash2 from '@lucide/svelte/icons/trash-2';
  import { errorMessage } from '../../lib/errors';
  import ConfirmDialog from '../../components/ConfirmDialog.svelte';
  import Picker from './Picker.svelte';
  import { todayIso } from './format';
  import type { Activity, Client, Timeblock, TimeblockInput } from './api';

  // The modal a timeblock is edited or created in. A `timeblock` opens it on a
  // stored block, and no `timeblock` opens it on the unsaved `draft` the
  // calendar made from a click or a drag.
  let {
    timeblock,
    draft = null,
    clients,
    activities,
    description,
    clientId,
    activityId,
    ondescription,
    oncommit,
    onchooseclient,
    onchooseactivity,
    onadd,
    onupdate,
    ondelete,
    onnewclient,
    onnewactivity,
    oncancel,
  }: {
    timeblock: Timeblock | null;
    draft?: { date: string; start: string; end: string } | null;
    clients: Client[];
    activities: Activity[];
    description: string;
    clientId: number | '';
    activityId: number | '';
    ondescription: (value: string) => void;
    // The description field is settled, which is when a live run is told.
    oncommit: () => void;
    onchooseclient: (id: number | '') => void;
    onchooseactivity: (id: number | '') => void;
    onadd: (input: TimeblockInput) => Promise<Timeblock>;
    onupdate: (id: number, input: TimeblockInput) => Promise<Timeblock>;
    ondelete: (id: number) => Promise<void>;
    onnewclient: (name: string) => Promise<Client>;
    onnewactivity: (name: string) => Promise<Activity>;
    oncancel: () => void;
  } = $props();

  const titleId = $props.id();
  let dialog: HTMLDivElement;
  let cancelButton: HTMLButtonElement;
  // The confirmation that is open, or nothing.
  let confirming = $state(false);
  let error = $state('');
  let busy = $state(false);

  // svelte-ignore state_referenced_locally
  let date = $state(timeblock?.date ?? draft?.date ?? todayIso());
  // svelte-ignore state_referenced_locally
  let start = $state(timeblock?.start ?? draft?.start ?? '09:00');
  // svelte-ignore state_referenced_locally
  let end = $state(timeblock?.end ?? draft?.end ?? '09:30');
  // svelte-ignore state_referenced_locally
  let text = $state(timeblock?.description ?? description);
  // svelte-ignore state_referenced_locally
  let client = $state<number | ''>(timeblock?.client_id ?? clientId);
  // svelte-ignore state_referenced_locally
  let activity = $state<number | ''>(timeblock?.activity_id ?? activityId);

  const isDraft = $derived(timeblock === null);

  // Everything a saved timeblock needs, named when it is missing. The backend
  // allows an empty description, but the screen asks for one.
  const missing = $derived.by(() => {
    const out: string[] = [];
    if (text.trim() === '') out.push('a description');
    if (client === '') out.push('a client');
    if (activity === '') out.push('an activity');
    return out;
  });

  // Focus starts on Cancel, so Enter never saves by accident, and it returns to
  // where it was when the modal closes.
  onMount(() => {
    const before = document.activeElement;
    cancelButton.focus();
    return () => {
      if (before instanceof HTMLElement) before.focus();
    };
  });

  // The dialog is modal, so no key reaches the shell behind it. Escape closes
  // the modal without saving, and the arrow keys never change sub-feature.
  function onkeydown(event: KeyboardEvent) {
    event.stopPropagation();
    if (event.key === 'Escape') {
      event.preventDefault();
      oncancel();
    } else if (event.key === 'Tab') {
      const focusable = [...dialog.querySelectorAll<HTMLElement>('input, button, [tabindex]:not([tabindex="-1"])')];
      const edge = event.shiftKey ? focusable[0] : focusable[focusable.length - 1];
      if (document.activeElement === edge) {
        event.preventDefault();
        (event.shiftKey ? focusable[focusable.length - 1] : focusable[0]).focus();
      }
    }
  }

  async function save() {
    if (busy) return;
    if (missing.length > 0) {
      error = missing.length === 1 ? `Choose ${missing[0]}.` : `Choose ${missing.slice(0, -1).join(', ')} and ${missing.at(-1)}.`;
      return;
    }
    busy = true;
    error = '';
    try {
      const input: TimeblockInput = {
        client_id: client as number,
        activity_id: activity as number,
        date,
        start: start.trim(),
        end: end.trim(),
        description: text.trim(),
      };
      if (timeblock) await onupdate(timeblock.id, input);
      else await onadd(input);
      oncancel();
    } catch (e) {
      // A refusal keeps the modal open with the backend's own words.
      error = errorMessage(e);
    } finally {
      busy = false;
    }
  }

  async function confirmDelete() {
    if (!timeblock) return;
    busy = true;
    error = '';
    try {
      await ondelete(timeblock.id);
      oncancel();
    } catch (e) {
      error = errorMessage(e);
    } finally {
      busy = false;
      confirming = false;
    }
  }
</script>

<div class="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
  <div
    bind:this={dialog}
    role="dialog"
    aria-modal="true"
    aria-labelledby={titleId}
    tabindex="-1"
    class="flex w-full max-w-lg flex-col gap-4 rounded-lg border border-border bg-popover p-6 text-popover-fg shadow-xl"
    {onkeydown}
  >
    <h2 id={titleId} class="text-lg font-semibold">{isDraft ? 'New timeblock' : 'Timeblock'}</h2>

    <div class="flex flex-col gap-3">
      <div class="flex flex-col gap-1">
        <span class="text-xs text-dim">Description</span>
        <input
          class="input w-full"
          aria-label="Description"
          placeholder="What are you working on?"
          value={text}
          oninput={(event) => {
            text = event.currentTarget.value;
            ondescription(text);
          }}
          onchange={oncommit}
        />
      </div>

      <div class="flex flex-wrap gap-3">
        <div class="flex flex-col gap-1">
          <span class="text-xs text-dim">Activity</span>
          <Picker
            label="Activity"
            listLabel="Activities"
            fieldLabel="New activity"
            addLabel="Add activity"
            emptyLabel="No activities yet."
            items={activities}
            chosen={activities.find((item) => item.id === activity) ?? null}
            onadd={onnewactivity}
            onchoose={(item) => (activity = item?.id ?? '')}
            ondelete={async () => {}}
            confirmTitle={(item) => `Delete activity "${item.name}"?`}
          />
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
            chosen={clients.find((item) => item.id === client) ?? null}
            onadd={onnewclient}
            onchoose={(item) => (client = item?.id ?? '')}
            ondelete={async () => {}}
            confirmTitle={(item) => `Delete client "${item.name}"?`}
          />
        </div>
      </div>

      <div class="flex flex-wrap gap-3">
        <div class="flex flex-col gap-1">
          <span class="text-xs text-dim">Date</span>
          <input type="date" class="input" aria-label="Date" bind:value={date} />
        </div>
        <div class="flex flex-col gap-1">
          <span class="text-xs text-dim">Start</span>
          <input class="input w-24" aria-label="Start" placeholder="HH:MM" inputmode="numeric" maxlength="5" bind:value={start} />
        </div>
        <div class="flex flex-col gap-1">
          <span class="text-xs text-dim">End</span>
          <input class="input w-24" aria-label="End" placeholder="HH:MM" inputmode="numeric" maxlength="5" bind:value={end} />
        </div>
      </div>
    </div>

    {#if error}
      <p role="alert" class="text-sm text-red-500">{error}</p>
    {/if}

    <div class="flex justify-between gap-3">
      {#if timeblock}
        <button
          type="button"
          class="rounded-md p-1.5 text-dim hover:bg-card hover:text-red-500"
          title="Delete"
          aria-label="Delete"
          onclick={() => (confirming = true)}
        >
          <Trash2 aria-hidden="true" class="size-5" />
        </button>
      {:else}
        <span></span>
      {/if}

      <div class="flex gap-3">
        <button type="button" bind:this={cancelButton} class="rounded-md bg-card px-4 py-1.5 text-sm" onclick={oncancel}>
          Cancel
        </button>
        <button
          type="button"
          class="btn-primary rounded-md px-4 py-1.5 text-sm disabled:opacity-50"
          disabled={busy}
          onclick={save}
        >
          Update
        </button>
      </div>
    </div>
  </div>
</div>

{#if confirming && timeblock}
  <ConfirmDialog
    title={`Delete the timeblock on ${timeblock.date}?`}
    confirmLabel="Delete"
    onconfirm={confirmDelete}
    oncancel={() => (confirming = false)}
  >
    <p>{timeblock.start} to {timeblock.end}, {timeblock.activity} for {timeblock.client}. This cannot be undone.</p>
  </ConfirmDialog>
{/if}