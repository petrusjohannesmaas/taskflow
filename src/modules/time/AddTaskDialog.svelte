<script lang="ts">
  import { toast } from 'svelte-sonner';
  import { Button } from '$lib/components/ui/button/index.js';
  import * as Dialog from '$lib/components/ui/dialog/index.js';
  import { Input } from '$lib/components/ui/input/index.js';
  import TimeSelect from '../../components/TimeSelect.svelte';
  import { navigation } from '../../lib/navigation.svelte';
  import { taskDialog } from './taskDialog.svelte';
  import { withDate } from './tasks';

  // The form that adds a task. Tasks owns the save, its error and whether a
  // key is saved, because it learns them from its own list call.
  let {
    noKey = false,
    busy = false,
    error = '',
    onadd,
  }: {
    noKey?: boolean;
    busy?: boolean;
    error?: string;
    onadd: (event: SubmitEvent) => void;
  } = $props();

  // Set while the typed time is not a 24-hour time, so its message shows under
  // the field and the save waits.
  let timeInvalid = $state(false);

  // Closing from the user keeps a typed draft for Undo. A close from a save
  // goes through taskDialog.close() and never reaches here.
  function openChanged(next: boolean) {
    if (next) return;
    if (taskDialog.discard()) {
      toast('Task discarded', {
        duration: 5000,
        action: { label: 'Undo', onClick: () => taskDialog.undo() },
      });
    }
  }

  function openSettings() {
    taskDialog.close();
    navigation.openSettings('unique');
  }

  // A modal dialog stops every key from reaching the shell behind it, so Up and
  // Down stay on Home while it is open. That also hides Escape from the
  // document listener bits-ui uses, so the dialog closes itself here.
  function onkeydown(event: KeyboardEvent) {
    event.stopPropagation();
    if (event.key === 'Escape') {
      event.preventDefault();
      openChanged(false);
    }
  }
</script>

{#if taskDialog.isOpen}
  <Dialog.Root open onOpenChange={openChanged}>
  <Dialog.Content data-testid="add-task-dialog" class="sm:max-w-md" {onkeydown}>
    <Dialog.Header>
      <Dialog.Title>Add a task</Dialog.Title>
    </Dialog.Header>

    {#if noKey}
      <div class="flex flex-col gap-3">
        <p>Add your Todoist API key in Settings to add tasks.</p>
        <Dialog.Footer>
          <Button onclick={openSettings}>Open Settings</Button>
        </Dialog.Footer>
      </div>
    {:else}
      <form class="flex flex-col gap-3" novalidate onsubmit={onadd}>
        <Input aria-label="Title" placeholder="Task" bind:value={taskDialog.draft.title} />
        <Input aria-label="Description" placeholder="Description" bind:value={taskDialog.draft.description} />
        <Input
          type="date"
          class="w-auto"
          aria-label="Date"
          value={taskDialog.draft.date}
          oninput={(event) => (taskDialog.draft = withDate(taskDialog.draft, event.currentTarget.value))}
        />
        <TimeSelect
          value={taskDialog.draft.time}
          disabled={!taskDialog.draft.date}
          bind:invalid={timeInvalid}
          onchange={(text) => (taskDialog.draft = { ...taskDialog.draft, time: text })}
        />

        {#if error}
          <p role="alert" class="text-sm text-destructive">{error}</p>
        {/if}

        <Dialog.Footer>
          <Button type="submit" disabled={busy}>Add</Button>
        </Dialog.Footer>
      </form>
    {/if}
  </Dialog.Content>
</Dialog.Root>
{/if}
