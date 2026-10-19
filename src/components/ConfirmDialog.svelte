<script lang="ts">
  import { onMount, type Snippet } from 'svelte';

  let {
    title,
    confirmLabel = 'Confirm',
    onconfirm,
    oncancel,
    children,
  }: {
    title: string;
    confirmLabel?: string;
    onconfirm: () => void;
    oncancel: () => void;
    children?: Snippet;
  } = $props();

  const titleId = $props.id();
  let dialog: HTMLDivElement;
  let cancelButton: HTMLButtonElement;

  // Focus starts on Cancel, so Enter never confirms by accident. It returns to
  // where it was when the dialog closes.
  onMount(() => {
    const before = document.activeElement;
    cancelButton.focus();
    return () => {
      if (before instanceof HTMLElement) before.focus();
    };
  });

  // The dialog is modal, so no key reaches the shell behind it. Escape would
  // otherwise leave the module, and the arrow keys would change sub-feature.
  function onkeydown(event: KeyboardEvent) {
    event.stopPropagation();
    if (event.key === 'Escape') {
      event.preventDefault();
      oncancel();
    } else if (event.key === 'Tab') {
      // Keeps Tab inside the two buttons.
      const buttons = [...dialog.querySelectorAll('button')];
      const edge = event.shiftKey ? buttons[0] : buttons[buttons.length - 1];
      if (document.activeElement === edge) {
        event.preventDefault();
        (event.shiftKey ? buttons[buttons.length - 1] : buttons[0]).focus();
      }
    }
  }
</script>

<div class="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
  <div
    bind:this={dialog}
    role="alertdialog"
    aria-modal="true"
    aria-labelledby={titleId}
    tabindex="-1"
    class="flex w-full max-w-md flex-col gap-4 rounded-lg border border-border bg-popover p-6 text-popover-foreground shadow-xl"
    {onkeydown}
  >
    <h2 id={titleId} class="text-lg font-semibold">{title}</h2>
    <div class="flex flex-col gap-2 text-sm text-muted-foreground">
      {@render children?.()}
    </div>
    <div class="flex justify-end gap-3">
      <button type="button" bind:this={cancelButton} class="rounded-md bg-card px-4 py-1.5 text-sm" onclick={oncancel}>
        Cancel
      </button>
      <button type="button" class="rounded-md bg-red-600 px-4 py-1.5 text-sm text-white" onclick={onconfirm}>
        {confirmLabel}
      </button>
    </div>
  </div>
</div>
