<script lang="ts">
  import { onMount } from 'svelte';
  import KeyRound from '@lucide/svelte/icons/key-round';
  import { Button } from '$lib/components/ui/button/index.js';
  import { Input } from '$lib/components/ui/input/index.js';
  import ConfirmDialog from '../../components/ConfirmDialog.svelte';
  import { errorKind, errorMessage } from '../../lib/errors';
  import { addTask, completeTask, deleteTask, listTasks, updateTask, type Task } from './api';
  import { todayIso } from './format';
  import TaskItem from './TaskItem.svelte';
  import { blankDraft, draftToInput, groupTasks, withDate, type TaskDraft } from './tasks';
  import type { SubFeature } from '../types';

  let { subFeature }: { subFeature: SubFeature } = $props();

  let tasks = $state<Task[]>([]);
  // True once the Inbox has loaded, so an empty list is only called empty when it is.
  let loaded = $state(false);
  let noKey = $state(false);
  let error = $state('');
  let busy = $state(false);
  // The date the columns sort against. It is read when the list loads, which is
  // the only time the screen can notice a new day.
  let today = $state(todayIso());

  let draft = $state<TaskDraft>(blankDraft());
  let editingId = $state<string | null>(null);
  let edit = $state<TaskDraft>(blankDraft());
  let deleting = $state<Task | null>(null);

  const columns = $derived(groupTasks(tasks, today));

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
    today = todayIso();
    try {
      tasks = await listTasks();
      loaded = true;
      noKey = false;
    } catch (e) {
      fail(e);
    }
  }

  onMount(reload);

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
    const input = draftToInput(draft);
    if (await change(() => addTask(input))) draft = blankDraft();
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
    const input = draftToInput(edit);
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
</script>

<div class="mx-auto flex h-full max-w-5xl flex-col gap-4 pt-6">
  <h2 class="text-xl font-semibold">{subFeature.name}</h2>

  {#if noKey}
    <div class="flex flex-col items-center gap-3 pt-10 text-center">
      <KeyRound aria-hidden="true" class="size-10 text-muted-foreground" />
      <p>Add your Todoist API key in Settings, API Keys to see and manage your Inbox here.</p>
    </div>
  {:else}
    <form class="flex w-full flex-wrap items-end gap-2" novalidate onsubmit={add}>
      <Input class="min-w-48 flex-[2]" aria-label="Title" placeholder="New task" bind:value={draft.title} />
      <Input class="min-w-40 flex-1" aria-label="Description" placeholder="Description" bind:value={draft.description} />
      <Input
        type="date"
        class="w-auto"
        aria-label="Date"
        value={draft.date}
        oninput={(event) => (draft = withDate(draft, event.currentTarget.value))}
      />
      <Input
        class="w-24"
        aria-label="Time"
        placeholder="HH:MM"
        inputmode="numeric"
        maxlength="5"
        pattern="[0-2][0-9]:[0-5][0-9]"
        disabled={!draft.date}
        bind:value={draft.time}
      />
      <Button type="submit" disabled={busy}>Add</Button>
    </form>

    {#if error}
      <p role="alert" class="text-sm text-destructive">{error}</p>
    {/if}

    {#if loaded && tasks.length === 0}
      <p class="pt-6 text-center text-muted-foreground">Your Inbox is empty.</p>
    {:else}
      <div class="grid min-h-0 flex-1 grid-cols-2 gap-5 pb-2">
        <section aria-label="Upcoming" class="flex min-h-0 flex-col gap-2">
          <h3 class="text-sm font-medium text-muted-foreground">Upcoming</h3>
          {#if columns.upcoming.length === 0}
            <p class="text-sm text-muted-foreground">Nothing upcoming.</p>
          {:else}
            <ul class="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto pb-2">
              {#each columns.upcoming as task (task.id)}
                <TaskItem
                  {task}
                  {today}
                  {busy}
                  editing={editingId === task.id}
                  draft={edit}
                  onstartedit={() => startEdit(task)}
                  oncancel={() => (editingId = null)}
                  onedit={(next) => (edit = next)}
                  onsave={(event) => save(event, task.id)}
                  oncomplete={() => change(() => completeTask(task.id))}
                  ondelete={() => (deleting = task)}
                />
              {/each}
            </ul>
          {/if}
        </section>

        <div class="grid min-h-0 grid-rows-2 gap-5">
          <section aria-label="Overdue" class="flex min-h-0 flex-col gap-2">
            <h3 class="text-sm font-medium text-muted-foreground">Overdue</h3>
            {#if columns.overdue.length === 0}
              <p class="text-sm text-muted-foreground">Nothing overdue.</p>
            {:else}
              <ul class="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto pb-2">
                {#each columns.overdue as task (task.id)}
                  <TaskItem
                    {task}
                    {today}
                    {busy}
                    editing={editingId === task.id}
                    draft={edit}
                    onstartedit={() => startEdit(task)}
                    oncancel={() => (editingId = null)}
                    onedit={(next) => (edit = next)}
                    onsave={(event) => save(event, task.id)}
                    oncomplete={() => change(() => completeTask(task.id))}
                    ondelete={() => (deleting = task)}
                  />
                {/each}
              </ul>
            {/if}
          </section>

          <section aria-label="Unplanned" class="flex min-h-0 flex-col gap-2">
            <h3 class="text-sm font-medium text-muted-foreground">Unplanned</h3>
            {#if columns.unplanned.length === 0}
              <p class="text-sm text-muted-foreground">No unplanned tasks.</p>
            {:else}
              <ul class="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto pb-2">
                {#each columns.unplanned as task (task.id)}
                  <TaskItem
                    {task}
                    {today}
                    {busy}
                    editing={editingId === task.id}
                    draft={edit}
                    onstartedit={() => startEdit(task)}
                    oncancel={() => (editingId = null)}
                    onedit={(next) => (edit = next)}
                    onsave={(event) => save(event, task.id)}
                    oncomplete={() => change(() => completeTask(task.id))}
                    ondelete={() => (deleting = task)}
                  />
                {/each}
              </ul>
            {/if}
          </section>
        </div>
      </div>
    {/if}
  {/if}
</div>

{#if deleting}
  <ConfirmDialog title={`Delete "${deleting.title}"?`} confirmLabel="Delete" onconfirm={confirmDelete} oncancel={() => (deleting = null)}>
    <p>The task is deleted from Todoist as well, and this cannot be undone.</p>
  </ConfirmDialog>
{/if}
