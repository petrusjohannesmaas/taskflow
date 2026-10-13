<script lang="ts">
  import { errorMessage } from '../../lib/errors';
  import VaultGate from './VaultGate.svelte';
  import { copyField } from './api';
  import type { EntrySummary, VaultField } from './api';
  import { vaultSearch } from './search';
  import type { SubFeature } from '../types';

  let { subFeature }: { subFeature: SubFeature } = $props();

  let entries = $state<EntrySummary[]>([]);
  let shown = $state<EntrySummary[]>([]);
  let query = $state('');
  let error = $state('');
  let onlyTotp = $state(false);
  // Which entry and field were last copied, so the row can say so.
  let copied = $state('');
  let busy = $state(false);

  // The toggle narrows what the search already returned, so it stays instant.
  let totpCount = $derived(entries.filter((e) => e.has_totp).length);
  let filtered = $derived(onlyTotp ? shown.filter((e) => e.has_totp) : shown);

  // The backend holds the vault, so filtering is a call rather than a local
  // slice. Searching a big vault should not walk every field on the main thread.
  const search = vaultSearch();

  async function runSearch(text: string) {
    try {
      shown = await search(text);
    } catch (e) {
      error = errorMessage(e);
    }
  }

  async function copy(entry: EntrySummary, field: VaultField) {
    if (busy) return;
    busy = true;
    error = '';
    try {
      await copyField(entry.id, field);
      copied = `${entry.id}:${field}`;
      setTimeout(() => {
        if (copied === `${entry.id}:${field}`) copied = '';
      }, 1500);
    } catch (e) {
      error = errorMessage(e);
    } finally {
      busy = false;
    }
  }
</script>

<VaultGate {subFeature} onunlock={(all) => { entries = all; shown = all; }}>
  <div class="mx-auto flex h-full w-full max-w-2xl flex-col gap-4 pt-10">
    <h2 class="text-xl font-semibold">{subFeature.name}</h2>

    <input
      type="search"
      class="input w-full"
      aria-label="Search entries"
      placeholder="Search {entries.length} entries"
      bind:value={query}
      oninput={(e) => runSearch(e.currentTarget.value)}
    />

    {#if error}
      <p role="alert" class="text-sm text-red-500">{error}</p>
    {/if}

    <!-- Only the list scrolls, so the heading and search stay put. -->
    <ul class="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto pb-2">
      {#each filtered as entry (entry.id)}
        <li class="flex items-center gap-3 rounded-md border border-border bg-card px-4 py-2.5">
          <div class="flex min-w-0 flex-col">
            <span class="truncate text-sm font-medium">{entry.title || 'Untitled'}</span>
            <span class="truncate text-xs text-dim">
              {entry.username || 'no username'}{#if entry.group}&nbsp;· {entry.group}{/if}
            </span>
          </div>

          {#if entry.has_totp}
            <span class="shrink-0 rounded-full border border-border px-2 py-0.5 text-[10px] uppercase tracking-wide text-dim">totp</span>
          {/if}

          <div class="ml-auto flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              class="rounded-md border border-border px-2.5 py-1 text-xs disabled:opacity-50"
              disabled={busy || !entry.username}
              onclick={() => copy(entry, 'username')}
            >
              {copied === `${entry.id}:username` ? 'Copied' : 'User'}
            </button>
            <button
              type="button"
              class="rounded-md border border-border px-2.5 py-1 text-xs disabled:opacity-50"
              disabled={busy}
              onclick={() => copy(entry, 'password')}
            >
              {copied === `${entry.id}:password` ? 'Copied' : 'Password'}
            </button>
          </div>
        </li>
      {:else}
        <li class="text-sm text-dim">Nothing matches that search.</li>
      {/each}
    </ul>

    <label class="flex items-center gap-2 self-start text-xs text-dim">
      <input type="checkbox" bind:checked={onlyTotp} />
      Only entries with a TOTP code
      {#if totpCount}<span>({totpCount})</span>{/if}
    </label>
  </div>
</VaultGate>