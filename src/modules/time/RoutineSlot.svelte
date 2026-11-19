<script lang="ts">
  import Moon from '@lucide/svelte/icons/moon';
  import Sun from '@lucide/svelte/icons/sun';
  import Sunrise from '@lucide/svelte/icons/sunrise';
  import Check from '@lucide/svelte/icons/check';
  import Pencil from '@lucide/svelte/icons/pencil';
  import Plus from '@lucide/svelte/icons/plus';
  import Trash2 from '@lucide/svelte/icons/trash-2';
  import X from '@lucide/svelte/icons/x';
  import Icon from '../../components/Icon.svelte';
  import ConfirmDialog from '../../components/ConfirmDialog.svelte';
  import BlockDialog from './BlockDialog.svelte';
  import { Button } from '$lib/components/ui/button/index.js';
  import { Card } from '$lib/components/ui/card/index.js';
  import { errorMessage } from '../../lib/errors';
  import { DEFAULT_ICON } from '$lib/icons';
  import { BLOCKS_PER_SLOT, type RoutineItem, type RoutineSlot, type RoutineState } from './api';

  // The screen owns the day and the changes. A slot shows its blocks and asks
  // for each change, which rejects with the backend's error.
  let {
    slot,
    busy = false,
    canEdit = true,
    onstate,
    onadd,
    onedit,
    onremove,
  }: {
    slot: RoutineSlot;
    busy?: boolean;
    // False on a past day, where a change would start today and so not show.
    canEdit?: boolean;
    onstate: (item: RoutineItem, state: RoutineState) => void;
    onadd: (slot: string, title: string, icon: string, description: string) => Promise<unknown>;
    onedit: (item: RoutineItem, title: string, icon: string, description: string) => Promise<unknown>;
    onremove: (item: RoutineItem) => Promise<unknown>;
  } = $props();

  // The slot icons load straight from the package, not through the lazy loader.
  const SLOT_ICONS = {
    morning: { name: 'sunrise', Icon: Sunrise },
    afternoon: { name: 'sun', Icon: Sun },
    evening: { name: 'moon', Icon: Moon },
  } as const;

  const shown = $derived(SLOT_ICONS[slot.key]);
  const SlotIcon = $derived(shown.Icon);
  const headingId = $props.id();

  // Pressing the button of the state a block already has sets it open again.
  const choose = (item: RoutineItem, state: 'ticked' | 'crossed') =>
    onstate(item, item.state === state ? 'open' : state);

  // A slot holds three blocks, so the places left over show a dashed card.
  const freePlaces = $derived(Math.max(0, BLOCKS_PER_SLOT - slot.items.length));

  // The one dialog adds a block, or edits the block it opened on.
  let formOpen = $state(false);
  let editing = $state<RoutineItem | null>(null);

  const formTitle = $derived(editing?.title ?? '');
  const formIcon = $derived(editing?.icon ?? DEFAULT_ICON);
  const formDescription = $derived(editing?.description ?? '');

  function startAdd() {
    editing = null;
    formOpen = true;
  }

  function startEdit(item: RoutineItem) {
    editing = item;
    formOpen = true;
  }

  function save(values: { title: string; icon: string; description: string }) {
    const item = editing;
    return item
      ? onedit(item, values.title, values.icon, values.description)
      : onadd(slot.key, values.title, values.icon, values.description);
  }

  let deleting = $state<RoutineItem | null>(null);
  let removeError = $state('');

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

<section aria-labelledby={headingId} data-slot={slot.key} class="min-w-0">
  <h3 id={headingId} class="mb-2 flex items-center gap-2 text-sm font-medium text-muted-foreground">
    <span data-icon={shown.name}>
      <SlotIcon aria-hidden="true" class="size-4" />
    </span>
    {slot.name}
  </h3>

  <ul class="flex flex-col gap-2">
    {#each slot.items as item (item.id)}
      <li data-block>
        <Card class="gap-2 p-3">
          <div class="flex items-start gap-2">
            <span data-icon={item.icon} class="mt-0.5 text-muted-foreground">
              <Icon name={item.icon} />
            </span>
            <h4
              class="min-w-0 flex-1 break-words text-sm font-medium {item.state === 'crossed'
                ? 'text-muted-foreground line-through'
                : ''}"
            >
              {item.title}
            </h4>
            <div class="flex shrink-0">
              {#if canEdit}
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label="Edit {item.title}"
                  title="Edit"
                  class="text-muted-foreground hover:text-foreground"
                  disabled={busy}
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
                  disabled={busy}
                  onclick={() => (deleting = item)}
                >
                  <Trash2 aria-hidden="true" class="size-4" />
                </Button>
              {/if}
            </div>
          </div>
          {#if item.description}
            <p class="line-clamp-2 text-xs text-muted-foreground">{item.description}</p>
          {/if}
          <div class="flex gap-2">
            <Button
              variant={item.state === 'ticked' ? 'default' : 'outline'}
              size="icon-sm"
              aria-label="Tick {item.title}"
              aria-pressed={item.state === 'ticked'}
              title="Tick"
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
              disabled={busy}
              onclick={() => choose(item, 'crossed')}
            >
              <X aria-hidden="true" class="size-4" />
            </Button>
          </div>
        </Card>
      </li>
    {/each}

    {#if canEdit}
      {#each Array(freePlaces) as _, place (place)}
        <li>
          <Button
            variant="outline"
            aria-label="Add block"
            class="h-20 w-full border-dashed text-muted-foreground"
            onclick={startAdd}
          >
            <Plus aria-hidden="true" class="size-4" />
            Add block
          </Button>
        </li>
      {/each}
    {/if}
  </ul>

  {#if removeError}
    <p role="alert" class="mt-2 text-sm text-destructive">{removeError}</p>
  {/if}
</section>

<BlockDialog
  bind:open={formOpen}
  mode={editing ? 'edit' : 'add'}
  initial={{ title: formTitle, icon: formIcon, description: formDescription }}
  {busy}
  onsave={save}
/>

{#if deleting}
  <ConfirmDialog
    title={`Remove "${deleting.title}"?`}
    confirmLabel="Remove"
    onconfirm={confirmRemove}
    oncancel={() => (deleting = null)}
  >
    <p>This removes it from today onward. Earlier days still show it.</p>
  </ConfirmDialog>
{/if}
