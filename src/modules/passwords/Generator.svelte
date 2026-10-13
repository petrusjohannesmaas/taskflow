<script lang="ts">
  import Eye from '@lucide/svelte/icons/eye';
  import EyeOff from '@lucide/svelte/icons/eye-off';
  import Copy from '@lucide/svelte/icons/copy';
  import Check from '@lucide/svelte/icons/check';
  import RefreshCw from '@lucide/svelte/icons/refresh-cw';
  import ChevronDown from '@lucide/svelte/icons/chevron-down';
  import { errorMessage } from '../../lib/errors';
  import { copyText, generatePassphrase, generatePassword } from './api';
  import type { Generated, Quality } from './api';
  import type { SubFeature } from '../types';

  let { subFeature }: { subFeature: SubFeature } = $props();

  type Mode = 'password' | 'passphrase';

  let mode = $state<Mode>('password');
  let length = $state(16);
  let upper = $state(true);
  let lower = $state(true);
  let digits = $state(true);
  let symbols = $state(true);
  let extended = $state(false);
  let words = $state(6);
  let separator = $state('-');
  let capitalise = $state(false);
  let includeNumber = $state(false);

  let advanced = $state(false);
  let revealed = $state(false);
  let copied = $state(false);
  let generated = $state<Generated | null>(null);
  let error = $state('');

// The character types, in the order the row shows them.
  const types = [
    { key: 'upper', label: 'A-Z' },
    { key: 'lower', label: 'a-z' },
    { key: 'digits', label: '0-9' },
    { key: 'symbols', label: '/ * + & % …' },
    { key: 'extended', label: 'Extended ASCII' },
  ] as const;

  type TypeKey = (typeof types)[number]['key'];

  const qualityText: Record<Quality, string> = {
    weak: 'Weak',
    fair: 'Fair',
    good: 'Good',
    excellent: 'Excellent',
  };

  const qualityColour: Record<Quality, string> = {
    weak: 'bg-red-500',
    fair: 'bg-orange-500',
    good: 'bg-amber-400',
    excellent: 'bg-green-500',
  };

  // Any character type left on would produce a password of one character.
  let anyType = $derived(upper || lower || digits || symbols || extended);
  let marks = $derived({ upper, lower, digits, symbols, extended });
  let characters = $derived(generated?.value.length ?? 0);
  let barWidth = $derived(Math.min(((generated?.entropy ?? 0) / 128) * 100, 100));
  let masked = $derived(revealed || !generated ? generated?.value ?? '' : '•'.repeat(characters));

  async function regenerate() {
    // Every option is read here, so changing any of them draws a new value.
    try {
      generated =
        mode === 'password'
          ? await generatePassword({ length, upper, lower, digits, symbols, extended })
          : await generatePassphrase({ words, separator, capitalise, includeNumber });
      error = '';
    } catch (e) {
      generated = null;
      error = errorMessage(e);
    }

    // A fresh value starts hidden, and any earlier copy notice is stale.
    revealed = false;
    copied = false;
  }

  // Runs on load and again whenever an option changes.
  $effect(() => {
    void regenerate();
  });

  function toggle(name: TypeKey) {
    if (name === 'upper') upper = !upper;
    else if (name === 'lower') lower = !lower;
    else if (name === 'digits') digits = !digits;
    else if (name === 'symbols') symbols = !symbols;
    else if (name === 'extended') extended = !extended;
  }

  async function copyValue() {
    if (!generated) return;
    try {
      await copyText(generated.value);
      copied = true;
      setTimeout(() => (copied = false), 1500);
    } catch (e) {
      error = errorMessage(e);
    }
  }
</script>

<div class="mx-auto flex h-full w-full max-w-2xl flex-col gap-4 pt-10">
  <h2 class="text-xl font-semibold">{subFeature.name}</h2>

  <div class="flex items-stretch gap-2">
    <!-- Selectable rather than a button, so the value can still be picked up by
         hand when copying is not wanted. -->
    <div class="input flex-1 select-all truncate text-left font-mono" aria-label="Generated value">
      {masked}
    </div>

    <button
      type="button"
      class="rounded-md border border-border px-3 disabled:opacity-50"
      aria-label="Copy to clipboard"
      disabled={!generated}
      onclick={copyValue}
    >
      {#if copied}
        <Check aria-hidden="true" class="size-4 text-green-500" />
      {:else}
        <Copy aria-hidden="true" class="size-4" />
      {/if}
    </button>

    <button
      type="button"
      class="rounded-md border border-border px-3 disabled:opacity-50"
      aria-label={revealed ? 'Hide' : 'Reveal'}
      disabled={!generated}
      onclick={() => (revealed = !revealed)}
    >
      {#if revealed}<EyeOff aria-hidden="true" class="size-4" />{:else}<Eye aria-hidden="true" class="size-4" />{/if}
    </button>

    <button
      type="button"
      class="rounded-md border border-border px-3 disabled:opacity-50"
      aria-label="Generate again"
      disabled={!generated}
      onclick={regenerate}
    >
      <RefreshCw aria-hidden="true" class="size-4" />
    </button>
  </div>

  <!-- Full width is 128 bits, which is well past any reasonable password. -->
  <div class="h-1.5 w-full overflow-hidden rounded-full bg-card">
    {#if generated}
      <div class="h-full rounded-full {qualityColour[generated.quality]}" style="width: {barWidth}%"></div>
    {/if}
  </div>

  <div class="flex flex-wrap justify-between gap-x-6 gap-y-1 text-xs text-dim">
    <span>Password Quality: <span class="text-window-fg">{generated ? qualityText[generated.quality] : '—'}</span></span>
    <span>Characters: <span class="text-window-fg">{characters}</span></span>
    <span>Entropy: <span class="text-window-fg">{generated ? generated.entropy.toFixed(2) : '0.00'} bit</span></span>
  </div>

  <!-- Kept at a fixed height so the copy confirmation never shifts the page. -->
  <p class="flex h-4 items-center gap-1.5 text-xs text-green-500" aria-live="polite">
    {#if copied}<Check aria-hidden="true" class="size-3.5" />Copied to clipboard{/if}
  </p>

  {#if error}
    <p role="alert" class="text-sm text-red-500">{error}</p>
  {/if}

  <div class="mt-2 flex gap-1 self-start rounded-md border border-border p-1">
    {#each [{ id: 'password', name: 'Password' }, { id: 'passphrase', name: 'Passphrase' }] as tab (tab.id)}
      <button
        type="button"
        class="rounded px-3 py-1 text-sm {mode === tab.id ? 'bg-card font-medium' : 'text-dim'}"
        aria-pressed={mode === tab.id}
        onclick={() => (mode = tab.id as Mode)}
      >
        {tab.name}
      </button>
    {/each}
  </div>

  {#if mode === 'password'}
    <div class="flex items-center gap-3">
      <label for="generator-length" class="text-sm font-medium text-dim">Length:</label>
      <input
        id="generator-length"
        type="range"
        min="4"
        max="128"
        bind:value={length}
        class="min-w-0 flex-1 accent-accent-bg"
      />
      <input
        type="number"
        min="4"
        max="128"
        aria-label="Length"
        bind:value={length}
        class="input w-16"
      />
    </div>

    <h3 class="text-sm font-semibold">Character Types</h3>

    <div class="flex flex-wrap gap-2">
      {#each types as type (type.key)}
        <button
          type="button"
          class="rounded-md border px-4 py-1.5 text-sm {marks[type.key] ? 'border-accent-bg bg-accent-bg text-accent-fg' : 'border-border text-dim'}"
          aria-pressed={marks[type.key]}
          onclick={() => toggle(type.key)}
        >
          {type.label}
        </button>
      {/each}
    </div>

    {#if !anyType}
      <p class="text-xs text-red-500">Choose at least one character type.</p>
    {/if}
  {:else}
    <div class="flex items-center gap-3">
      <label for="generator-words" class="text-sm font-medium text-dim">Words:</label>
      <input id="generator-words" type="range" min="3" max="12" bind:value={words} class="min-w-0 flex-1 accent-accent-bg" />
      <input type="number" min="3" max="12" aria-label="Words" bind:value={words} class="input w-16" />
    </div>

    <div>
      <button
        type="button"
        class="flex items-center gap-1 text-sm font-medium"
        aria-expanded={advanced}
        onclick={() => (advanced = !advanced)}
      >
        Advanced
        <ChevronDown aria-hidden="true" class="size-4 transition {advanced ? 'rotate-180' : ''}" />
      </button>

      {#if advanced}
        <div class="mt-3 flex flex-col gap-3">
          <label class="flex items-center gap-2 text-sm" for="generator-separator">
            Separator
            <input id="generator-separator" class="input w-24" maxlength="3" bind:value={separator} />
          </label>

          <label class="flex items-center gap-2 text-sm">
            <input type="checkbox" bind:checked={capitalise} />
            Capitalise every word
          </label>

          <label class="flex items-center gap-2 text-sm">
            <input type="checkbox" bind:checked={includeNumber} />
            Add a number
          </label>
        </div>
      {/if}
    </div>
  {/if}
</div>