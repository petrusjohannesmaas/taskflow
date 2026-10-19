<script lang="ts">
  import Check from '@lucide/svelte/icons/check';
  import Pencil from '@lucide/svelte/icons/pencil';
  import Trash2 from '@lucide/svelte/icons/trash-2';
  import X from '@lucide/svelte/icons/x';
  import { Button } from '$lib/components/ui/button/index.js';
  import { Card } from '$lib/components/ui/card/index.js';
  import { Input } from '$lib/components/ui/input/index.js';
  import ConfirmDialog from '../../components/ConfirmDialog.svelte';
  import { errorMessage } from '../../lib/errors';
  import type { RoutineItem, RoutineState, RoutineWindow } from './api';

  // The three edit handlers reject with the backend's error. The window shows
  // it and keeps what was typed.
  let {
    window,
    busy = false,
    canEdit = true,
    onstate,
    onadd,
    onrename,
    onremove,
  }: {
    window: RoutineWindow;
    busy?: boolean;
    // False on a past day, where a change would start today and so not show.
    canEdit?: boolean;
    onstate: (item: RoutineItem, state: RoutineState) => void;
    onadd: (slot: string, title: string) => Promise<unknown>;
    onrename: (item: RoutineItem, title: string) => Promise<unknown>;
    onremove: (item: RoutineItem) => Promise<unknown>;
  } = $props();

  const headingId = $props.id();

  let newTitle = $state('');
  let addError = $state('');
  let editingId = $state<number | null>(null);
  let editTitle = $state('');
  let editError = $state('');
  let deleting = $state<RoutineItem | null>(null);
  let removeError = $state('');

  // A rename left open on one day must not be saved on a past one.
  $effect(() => {
    if (!canEdit) {
      editingId = null;
      editError = '';
    }
  });

  // Pressing the button of the state an item already has sets it open again.
  const choose = (item: RoutineItem, state: 'ticked' | 'crossed') => onstate(item, item.state === state ? 'open' : state);

  async function submitAdd(event: SubmitEvent) {
    event.preventDefault();
    addError = '';
    try {
      await onadd(window.key, newTitle);
      newTitle = '';
    } catch (e) {
      addError = errorMessage(e);
    }
  }

  function startEdit(item: RoutineItem) {
    editingId = item.id;
    editTitle = item.title;
    editError = '';
  }

  async function submitRename(event: SubmitEvent, item: RoutineItem) {
    event.preventDefault();
    editError = '';
    try {
      await onrename(item, editTitle);
      editingId = null;
    } catch (e) {
      editError = errorMessage(e);
    }
  }

  async function confirmRemove() {
    const item = deleting;
    deleting = null;
    if (!item) return;
    removeError = '';
    try {
      await onremove(item);
    } catch (e) {
      removeError = errorMessage(e);
    }
  }
</script>

<section aria-labelledby={headingId} data-window={window.key}>
  <Card class="gap-2 p-4">
    <h3 id={headingId} class="text-sm font-medium text-muted-foreground">{window.name}</h3>
  {#if window.items.length === 0}
    <p class="text-sm text-muted-foreground">No items yet.</p>
  {:else}
    <ul class="flex flex-col gap-1">
      {#each window.items as item (item.id)}
        <li class="flex items-center gap-2 text-sm">
          {#if editingId === item.id}
            <form class="flex min-w-0 flex-1 flex-wrap items-center gap-2" onsubmit={(e) => submitRename(e, item)}>
              <Input class="min-w-40 flex-1" aria-label="Rename {item.title}" bind:value={editTitle} />
              <Button type="submit" size="sm" disabled={busy}>Save</Button>
              <Button type="button" variant="secondary" size="sm" onclick={() => (editingId = null)}>Cancel</Button>
              {#if editError}
                <p role="alert" class="w-full text-sm text-destructive">{editError}</p>
              {/if}
            </form>
          {:else}
            <span class="min-w-0 flex-1 break-words {item.state === 'crossed' ? 'text-muted-foreground line-through' : ''}">{item.title}</span>
            <Button
              variant={item.state === 'ticked' ? 'default' : 'outline'}
              size="icon-sm"
              aria-label="Tick {item.title}"
              aria-pressed={item.state === 'ticked'}
              title="Tick"
              class={item.state === 'ticked' ? '' : 'text-muted-foreground'}
              disabled={busy}
              onclick={() => choose(item, 'ticked')}
            >
              <Check aria-hidden="true" class="size-4" />
            </Button>
            <Button
              variant={item.state === 'crossed' ? 'default' : 'outline'}
              size="icon-sm"
              aria-label="Cross out {item.title}"
              aria-pressed={item.state === 'crossed'}
              title="Cross out"
              class={item.state === 'crossed' ? '' : 'text-muted-foreground'}
              disabled={busy}
              onclick={() => choose(item, 'crossed')}
            >
              <X aria-hidden="true" class="size-4" />
            </Button>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="Rename {item.title}"
              title="Rename"
              class="text-muted-foreground hover:text-foreground"
              disabled={busy || !canEdit}
              onclick={() => startEdit(item)}
            >
              <Pencil aria-hidden="true" class="size-4" />
            </Button>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="Remove {item.title}"
              title="Remove"
              class="text-muted-foreground hover:text-destructive"
              disabled={busy || !canEdit}
              onclick={() => (deleting = item)}
            >
              <Trash2 aria-hidden="true" class="size-4" />
            </Button>
          {/if}
        </li>
      {/each}
    </ul>
  {/if}
  {#if removeError}
    <p role="alert" class="text-sm text-destructive">{removeError}</p>
  {/if}
  <form class="flex gap-2" onsubmit={submitAdd}>
    <Input
      class="min-w-0 flex-1"
      aria-label="New item in {window.name}"
      placeholder="New item"
      disabled={busy || !canEdit}
      bind:value={newTitle}
    />
    <Button type="submit" size="sm" aria-label="Add to {window.name}" disabled={busy || !canEdit}>Add</Button>
  </form>
  {#if addError}
    <p role="alert" class="text-sm text-destructive">{addError}</p>
  {/if}
  </Card>
</section>

{#if deleting}
  <ConfirmDialog title={`Remove "${deleting.title}"?`} confirmLabel="Remove" onconfirm={confirmRemove} oncancel={() => (deleting = null)}>
    <p>This removes it from today onward. Earlier days still show it.</p>
  </ConfirmDialog>
{/if}
