<script lang="ts">
  import { onDestroy } from 'svelte';
  import { errorMessage } from '../../lib/errors';
  import VaultGate from './VaultGate.svelte';
  import { entryTotp } from './api';
  import type { EntrySummary, TotpCode } from './api';
  import { vaultSearch } from './search';
  import type { SubFeature } from '../types';

  let { subFeature }: { subFeature: SubFeature } = $props();

  let shown = $state<EntrySummary[]>([]);
  let query = $state('');
  let error = $state('');
  // The code on screen, and the entry it belongs to.
  let current = $state<{ id: string; title: string; code: TotpCode } | null>(null);
  let remaining = $state(0);
  let busy = $state(false);

  let entries = $derived(shown.filter((e) => e.has_totp));

  const search = vaultSearch();

  async function runSearch(text: string) {
    try {
      shown = await search(text);
      error = '';
    } catch (e) {
      error = errorMessage(e);
    }
  }

  let ticker: ReturnType<typeof setInterval> | undefined;

  onDestroy(() => clearInterval(ticker));

  // The backend copies the code as it makes it, so a code on screen was copied.
  async function copyCode(entry: EntrySummary) {
    if (busy) return;
    busy = true;
    error = '';
    clearInterval(ticker);
    try {
      const code = await entryTotp(entry.id);
      current = { id: entry.id, title: entry.title, code };
      remaining = code.valid_for;
      // The countdown is local. Pressing the button again makes the next code.
      ticker = setInterval(() => {
        remaining -= 1;
        if (remaining <= 0) clearInterval(ticker);
      }, 1000);
    } catch (e) {
      current = null;
      error = errorMessage(e);
    } finally {
      busy = false;
    }
  }

  function label(source: TotpCode['source']) {
    return source === 'otp_field' ? 'otp field' : 'seed + settings';
  }
</script>

<VaultGate {subFeature} onunlock={(all) => { shown = all; }}>
  <div class="mx-auto flex h-full w-full max-w-2xl flex-col gap-4 pt-10">
    <h2 class="text-xl font-semibold">{subFeature.name}</h2>

    <input
      type="search"
      class="input w-full"
      aria-label="Search entries"
      placeholder="Search {entries.length} entries with a TOTP code"
      bind:value={query}
      oninput={(e) => runSearch(e.currentTarget.value)}
    />

    {#if current}
      <div class="flex items-baseline gap-3 rounded-md border border-border bg-card px-4 py-3">
        <span class="font-mono text-2xl tracking-widest">{current.code.code}</span>
        <span class="text-xs text-dim">{current.title}</span>
        <span class="ml-auto text-xs text-dim">{remaining}s left</span>
      </div>
      <p class="text-xs text-dim">
        Copied. From {label(current.code.source)}, {current.code.period}s steps.
      </p>
    {/if}

    {#if error}
      <p role="alert" class="text-sm text-red-500">{error}</p>
    {/if}

    <ul class="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto pb-2">
      {#each entries as entry (entry.id)}
        <li class="flex items-center gap-3 rounded-md border border-border bg-card px-4 py-2.5">
          <div class="flex min-w-0 flex-col">
            <span class="truncate text-sm font-medium">{entry.title || 'Untitled'}</span>
            <span class="truncate text-xs text-dim">{entry.username || 'no username'}{#if entry.group}&nbsp;· {entry.group}{/if}</span>
          </div>

          <button
            type="button"
            class="btn-primary ml-auto shrink-0 rounded-md px-3 py-1 text-xs disabled:opacity-50"
            disabled={busy}
            onclick={() => copyCode(entry)}
          >
            {current?.id === entry.id ? 'Copy again' : 'Copy code'}
          </button>
        </li>
      {:else}
        <li class="text-sm text-dim">
          {query.trim()
            ? 'Nothing with a TOTP code matches that search.'
            : 'No entry in this database has TOTP settings. Knipmes reads the `otp` field that KeePassXC 2.7 and newer write, and the older `TOTP Seed` and `TOTP Settings` pair.'}
        </li>
      {/each}
    </ul>
  </div>
</VaultGate>