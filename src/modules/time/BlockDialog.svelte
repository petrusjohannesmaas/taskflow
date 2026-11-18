<script lang="ts">
  import * as Dialog from '$lib/components/ui/dialog/index.js';
  import { Button } from '$lib/components/ui/button/index.js';
  import { Input } from '$lib/components/ui/input/index.js';
  import Icon from '../../components/Icon.svelte';
  import IconPicker from '../../components/IconPicker.svelte';
  import { errorMessage } from '../../lib/errors';

  // The add and edit form for a block. A save that the backend refuses keeps
  // the form open with what was typed.
  let {
    open = $bindable(false),
    mode = 'add',
    initial = { title: '', icon: 'circle-check', description: '' },
    busy = false,
    onsave,
  }: {
    open?: boolean;
    mode?: 'add' | 'edit';
    initial?: { title: string; icon: string; description: string };
    busy?: boolean;
    onsave: (values: { title: string; icon: string; description: string }) => Promise<unknown>;
  } = $props();

  const LIMIT = 50;

  let title = $state('');
  let icon = $state('circle-check');
  let description = $state('');
  let error = $state('');
  let picking = $state(false);

  // Each open starts from the block being edited, or from an empty block.
  $effect(() => {
    if (open) {
      title = initial.title;
      icon = initial.icon;
      description = initial.description;
      error = '';
    }
  });

  async function submit(event: SubmitEvent) {
    event.preventDefault();
    error = '';
    if (!title.trim()) {
      error = 'Enter a title for the item.';
      return;
    }
    if (description.length > LIMIT) {
      error = `Keep the description to ${LIMIT} characters or fewer.`;
      return;
    }
    try {
      await onsave({ title, icon, description });
      open = false;
    } catch (e) {
      error = errorMessage(e);
    }
  }

  // A modal dialog stops every key from reaching the shell behind it. Escape
  // closes it, since the shell would otherwise leave the module.
  function onkeydown(event: KeyboardEvent) {
    event.stopPropagation();
    if (event.key === 'Escape') {
      event.preventDefault();
      open = false;
    }
  }
</script>

<Dialog.Root bind:open>
  <Dialog.Content data-testid="block-dialog" class="sm:max-w-md" {onkeydown}>
    <Dialog.Header>
      <Dialog.Title>{mode === 'edit' ? 'Edit block' : 'Add block'}</Dialog.Title>
    </Dialog.Header>

    <form class="flex flex-col gap-3" novalidate onsubmit={submit}>
      <Input aria-label="Title" placeholder="Block" bind:value={title} />
      <Button type="button" variant="outline" aria-label="Pick an icon" class="w-fit" onclick={() => (picking = true)}>
        <span data-icon={icon}>
          <Icon name={icon} size={18} />
        </span>
        Icon
      </Button>
      <Input aria-label="Description" placeholder="Description" maxlength={LIMIT} bind:value={description} />

      {#if error}
        <p role="alert" class="text-sm text-destructive">{error}</p>
      {/if}

      <Dialog.Footer>
        <Button type="button" variant="outline" onclick={() => (open = false)}>Cancel</Button>
        <Button type="submit" disabled={busy}>Save</Button>
      </Dialog.Footer>
    </form>
  </Dialog.Content>
</Dialog.Root>

<IconPicker bind:open={picking} value={icon} onpick={(name) => (icon = name)} />
