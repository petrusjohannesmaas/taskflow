<script lang="ts">
  import type { Snippet } from 'svelte';
  import Trash2 from '@lucide/svelte/icons/trash-2';
  import ChevronDown from '@lucide/svelte/icons/chevron-down';
  import { Button } from '$lib/components/ui/button/index.js';
  import { Input } from '$lib/components/ui/input/index.js';
  import { errorMessage } from '../../lib/errors';
  import ConfirmDialog from '../../components/ConfirmDialog.svelte';

  export type PickerItem = { id: number; name: string; timeblocks: number };

  // A button that shows the choice, and a popover with a field and the list.
  // The field adds a name that is not there yet. When the screen hands in a way
  // to delete, every row can be deleted after the confirmation it also hands in.
  let {
    label,
    listLabel,
    fieldLabel,
    addLabel,
    emptyLabel,
    items,
    chosen,
    onadd,
    onchoose,
    ondelete,
    confirmTitle,
    confirmBody,
  }: {
    label: string;
    listLabel: string;
    fieldLabel: string;
    addLabel: string;
    emptyLabel: string;
    items: PickerItem[];
    chosen: PickerItem | null;
    onadd: (name: string) => Promise<PickerItem>;
    onchoose: (item: PickerItem | null) => void;
    ondelete?: (id: number) => Promise<void>;
    confirmTitle?: (item: PickerItem) => string;
    confirmBody?: Snippet<[PickerItem]>;
  } = $props();

  const panelId = $props.id();
  let button = $state<HTMLButtonElement | null>(null);

  let open = $state(false);
  let name = $state('');
  let error = $state('');
  let busy = $state(false);
  // What the open confirmation will delete, or nothing.
  let deleting = $state<PickerItem | null>(null);
  // Which row the arrow keys are on, or -1 when the list is not being walked.
  let highlighted = $state(-1);

  const field = $derived(name.trim().toLowerCase());
  const known = $derived(items.some((item) => item.name.toLowerCase() === field));
  const matches = $derived(field === '' ? items : items.filter((item) => item.name.toLowerCase().includes(field)));
  const isNew = $derived(field !== '' && !known);

  function toggle() {
    open = !open;
    error = '';
    highlighted = -1;
  }

  function close() {
    open = false;
    name = '';
    error = '';
    highlighted = -1;
  }

  // Choosing or closing puts the focus back on the button, the way the
  // confirmation puts it back where it was, so Escape never leaves the module.
  function finish() {
    close();
    button?.focus();
  }

  // Escape closes the popover and stops there, so it never leaves the module.
  function onkeydown(event: KeyboardEvent) {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      finish();
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (matches.length === 0) return;
      const step = event.key === 'ArrowDown' ? 1 : -1;
      const next = highlighted + step;
      highlighted = next < 0 ? matches.length - 1 : next >= matches.length ? 0 : next;
    } else if (event.key === 'Enter' && highlighted >= 0 && matches[highlighted]) {
      event.preventDefault();
      choose(matches[highlighted]);
    }
  }

  function choose(item: PickerItem) {
    onchoose(item);
    finish();
  }

  async function add() {
    if (busy || !isNew) return;
    busy = true;
    error = '';
    try {
      // The name goes as it was typed, because a client's folder is named after it.
      const added = await onadd(name.trim());
      // A name that was added is also the one being worked on, so the popover
      // stays open to show it in the list.
      onchoose(added);
      name = '';
      highlighted = -1;
    } catch (e) {
      error = errorMessage(e);
    } finally {
      busy = false;
    }
  }

  async function confirmDelete() {
    const target = deleting;
    deleting = null;
    if (!target) return;
    error = '';
    try {
      await ondelete?.(target.id);
    } catch (e) {
      error = errorMessage(e);
    }
  }
</script>

<div class="relative min-w-0">
  <Button
    bind:ref={button}
    variant="outline"
    aria-label={label}
    aria-expanded={open}
    aria-haspopup="dialog"
    aria-controls={open ? panelId : undefined}
    class="w-full justify-between text-left font-normal {chosen ? '' : 'text-muted-foreground'}"
    onclick={toggle}
  >
    <span class="truncate">{chosen?.name ?? `Choose a ${label.toLowerCase()}`}</span>
    <ChevronDown aria-hidden="true" class="size-4 shrink-0" />
  </Button>

  {#if open}
    <div
      id={panelId}
      role="dialog"
      aria-label={label}
      tabindex="-1"
      class="absolute top-full right-0 left-0 z-40 mt-1 flex flex-col gap-2 rounded-lg border border-border bg-popover p-3 text-popover-foreground shadow-lg"
      {onkeydown}
    >
      <Input
        class="w-full"
        aria-label={fieldLabel}
        placeholder={fieldLabel}
        bind:value={name}
        onkeydown={(event) => {
          if (event.key === 'Enter') {
            event.preventDefault();
            if (highlighted >= 0 && matches[highlighted]) choose(matches[highlighted]);
            else add();
          }
        }}
      />

      {#if isNew}
        <Button size="sm" class="self-start" disabled={busy} onclick={add}>
          {addLabel}
        </Button>
      {/if}

      {#if error}
        <p role="alert" class="text-sm text-destructive">{error}</p>
      {/if}

      {#if matches.length === 0}
        <p class="text-sm text-muted-foreground">{emptyLabel}</p>
      {:else}
        <ul aria-label={listLabel} class="flex max-h-56 flex-col gap-1 overflow-y-auto">
          {#each matches as item, index (item.id)}
            <li
              class="flex items-center justify-between gap-1 rounded-md px-1 {index === highlighted ? 'bg-card' : ''}"
              onmouseenter={() => (highlighted = index)}
            >
              <Button
                variant="ghost"
                class="h-auto min-w-0 flex-1 justify-start truncate px-1 py-1 text-left text-sm font-normal"
                onclick={() => choose(item)}
              >
                {item.name}
              </Button>
              {#if ondelete}
                <Button
                  variant="ghost"
                  size="icon-xs"
                  aria-label="Delete {label.toLowerCase()} {item.name}"
                  title="Delete"
                  class="text-muted-foreground hover:text-destructive"
                  onclick={() => (deleting = item)}
                >
                  <Trash2 aria-hidden="true" class="size-4" />
                </Button>
              {/if}
            </li>
          {/each}
        </ul>
      {/if}
    </div>
  {/if}
</div>

{#if deleting && confirmTitle}
  {@const target = deleting}
  <ConfirmDialog title={confirmTitle(target)} confirmLabel="Delete" onconfirm={confirmDelete} oncancel={() => (deleting = null)}>
    {@render confirmBody?.(target)}
  </ConfirmDialog>
{/if}
