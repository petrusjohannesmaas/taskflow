<script lang="ts">
  import { onMount } from 'svelte';
  import Check from '@lucide/svelte/icons/check';
  import KeyRound from '@lucide/svelte/icons/key-round';
  import Pencil from '@lucide/svelte/icons/pencil';
  import Trash2 from '@lucide/svelte/icons/trash-2';
  import ConfirmDialog from '../../components/ConfirmDialog.svelte';
  import { errorKind, errorMessage } from '../../lib/errors';
  import { addTask, completeTask, deleteTask, listTasks, updateTask, type Task, type TaskInput } from './api';
  import type { SubFeature } from '../types';

  let { subFeature }: { subFeature: SubFeature } = $props();

  type Draft = { title: string; description: string; date: string; time: string };
  const blank = (): Draft => ({ title: '', description: '', date: '', time: '' });

  let tasks = $state<Task[]>([]);
  // True once the Inbox has loaded, so an empty list is only called empty when it is.
  let loaded = $state(false);
  let noKey = $state(false);
  let error = $state('');
  let busy = $state(false);

  let draft = $state<Draft>(blank());
  let editingId = $state<string | null>(null);
  let edit = $state<Draft>(blank());
  let deleting = $state<Task | null>(null);

  // A missing key swaps the screen for the prompt. Any other failure shows its
  // message and leaves the list as it was.
  function fail(e: unknown) {
    if (errorKind(e) === 'no_key') {
      noKey = true;
      return;
    }
    error = errorMessage(e) + (errorKind(e) === 'rejected_key' ? ' Check the key in Settings, API Keys.' : '');
  }

  async function reload() {
    try {
      tasks = await listTasks();
      loaded = true;
      noKey = false;
    } catch (e) {
      fail(e);
    }
  }

  onMount(reload);

  const toInput = (d: Draft): TaskInput => ({
    title: d.title.trim(),
    description: d.description.trim() || null,
    date: d.date || null,
    time: d.date && d.time.trim() ? d.time.trim() : null,
  });

  // Runs one change against Todoist, then reloads the list. A failed change
  // reloads nothing, so the list stays as it was.
  async function change(action: () => Promise<unknown>): Promise<boolean> {
    if (busy) return false;
    busy = true;
    error = '';
    try {
      await action();
    } catch (e) {
      fail(e);
      busy = false;
      return false;
    }
    await reload();
    busy = false;
    return true;
  }

  async function add(event: SubmitEvent) {
    event.preventDefault();
    if (!draft.title.trim()) {
      error = 'Enter a title for the task.';
      return;
    }
    const input = toInput(draft);
    if (await change(() => addTask(input))) draft = blank();
  }

  function startEdit(task: Task) {
    editingId = task.id;
    edit = { title: task.title, description: task.description, date: task.date ?? '', time: task.time ?? '' };
  }

  async function save(event: SubmitEvent, id: string) {
    event.preventDefault();
    if (!edit.title.trim()) {
      error = 'Enter a title for the task.';
      return;
    }
    const input = toInput(edit);
    const task = tasks.find((t) => t.id === id);
    // Sending the date back would turn a recurring task into a one-off.
    if (task && edit.date === (task.date ?? '') && edit.time === (task.time ?? '')) input.keep_due = true;
    if (await change(() => updateTask(id, input))) editingId = null;
  }

  async function confirmDelete() {
    const task = deleting;
    deleting = null;
    if (task) await change(() => deleteTask(task.id));
  }

  // The time only makes sense with a date, so clearing the date clears it.
  function setDate(target: Draft, value: string) {
    target.date = value;
    if (!value) target.time = '';
  }
</script>

<div class="mx-auto flex h-full max-w-3xl flex-col gap-5 pt-6">
  <h2 class="text-xl font-semibold">{subFeature.name}</h2>

  {#if noKey}
    <div class="flex flex-col items-center gap-3 pt-10 text-center">
      <KeyRound aria-hidden="true" class="size-10 text-muted-foreground" />
      <p>Add your Todoist API key in Settings, API Keys to see and manage your Inbox here.</p>
    </div>
  {:else}
    <form class="flex flex-wrap items-end gap-2" onsubmit={add}>
      <input class="input min-w-48 flex-[2]" aria-label="Title" placeholder="New task" bind:value={draft.title} />
      <input class="input min-w-40 flex-1" aria-label="Description" placeholder="Description" bind:value={draft.description} />
      <input
        type="date"
        class="input"
        aria-label="Date"
        value={draft.date}
        oninput={(e) => setDate(draft, e.currentTarget.value)}
      />
      <input
        class="input w-24"
        aria-label="Time"
        placeholder="HH:MM"
        inputmode="numeric"
        maxlength="5"
        pattern="[0-2][0-9]:[0-5][0-9]"
        disabled={!draft.date}
        bind:value={draft.time}
      />
      <button type="submit" class="btn-primary rounded-md px-4 py-1.5 text-sm disabled:opacity-50" disabled={busy}>Add</button>
    </form>

    {#if error}
      <p role="alert" class="text-sm text-red-500">{error}</p>
    {/if}

    {#if loaded && tasks.length === 0}
      <p class="pt-6 text-center text-muted-foreground">Your Inbox is empty.</p>
    {/if}

    <ul class="flex min-h-0 flex-col gap-2 overflow-y-auto pb-2">
      {#each tasks as task (task.id)}
        <li class="rounded-lg border border-border bg-card p-3">
          {#if editingId === task.id}
            <form class="flex flex-wrap items-end gap-2" onsubmit={(e) => save(e, task.id)}>
              <input class="input min-w-48 flex-[2]" aria-label="Edit title" bind:value={edit.title} />
              <input class="input min-w-40 flex-1" aria-label="Edit description" bind:value={edit.description} />
              <input
                type="date"
                class="input"
                aria-label="Edit date"
                value={edit.date}
                oninput={(e) => setDate(edit, e.currentTarget.value)}
              />
              <input
                class="input w-24"
                aria-label="Edit time"
                placeholder="HH:MM"
                inputmode="numeric"
                maxlength="5"
                pattern="[0-2][0-9]:[0-5][0-9]"
                disabled={!edit.date}
                bind:value={edit.time}
              />
              <button type="submit" class="btn-primary rounded-md px-4 py-1.5 text-sm disabled:opacity-50" disabled={busy}>Save</button>
              <button type="button" class="rounded-md bg-background px-4 py-1.5 text-sm" onclick={() => (editingId = null)}>Cancel</button>
            </form>
          {:else}
            <div class="flex items-start gap-3">
              <button
                type="button"
                aria-label="Mark {task.title} done"
                title="Mark done"
                class="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full border border-border hover:bg-background"
                disabled={busy}
                onclick={() => change(() => completeTask(task.id))}
              >
                <Check aria-hidden="true" class="size-4 text-muted-foreground" />
              </button>
              <div class="min-w-0 flex-1">
                <p class="font-medium break-words">{task.title}</p>
                {#if task.description}
                  <p class="text-sm text-muted-foreground break-words">{task.description}</p>
                {/if}
                {#if task.date}
                  <p class="text-xs text-accent-text">
                    <span>{task.date}</span>
                    {#if task.time}<span>{task.time}</span>{/if}
                  </p>
                {/if}
              </div>
              <button
                type="button"
                aria-label="Edit {task.title}"
                title="Edit"
                class="rounded-md p-1.5 text-muted-foreground hover:bg-background hover:text-foreground"
                disabled={busy}
                onclick={() => startEdit(task)}
              >
                <Pencil aria-hidden="true" class="size-4" />
              </button>
              <button
                type="button"
                aria-label="Delete {task.title}"
                title="Delete"
                class="rounded-md p-1.5 text-muted-foreground hover:bg-background hover:text-red-500"
                disabled={busy}
                onclick={() => (deleting = task)}
              >
                <Trash2 aria-hidden="true" class="size-4" />
              </button>
            </div>
          {/if}
        </li>
      {/each}
    </ul>
  {/if}
</div>

{#if deleting}
  <ConfirmDialog title={`Delete "${deleting.title}"?`} confirmLabel="Delete" onconfirm={confirmDelete} oncancel={() => (deleting = null)}>
    <p>The task is deleted from Todoist as well, and this cannot be undone.</p>
  </ConfirmDialog>
{/if}
