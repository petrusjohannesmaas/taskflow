<script lang="ts">
  import { onMount } from 'svelte';
  import Clipboard from '@lucide/svelte/icons/clipboard';
  import { Button } from '$lib/components/ui/button/index.js';
  import { Input } from '$lib/components/ui/input/index.js';
  import { errorMessage } from '../../lib/errors';
  import { fieldClass } from '../../lib/field';
  import { settings } from '../../lib/settings.svelte';
  import { listClients, reportEntries, saveReportCsv, type Client } from './api';
  import { formatDuration, todayIso } from './format';
  import PieChart from './PieChart.svelte';
  import {
    colourFor,
    firstOfMonth,
    highlightJson,
    shareLabel,
    toCsv,
    toJson,
    totalMinutes,
    totalsByActivity,
    withMinutes,
    type Entry,
    type JsonToken,
  } from './reports';
  import type { SubFeature } from '../types';

  let { subFeature }: { subFeature: SubFeature } = $props();

  let clients = $state<Client[]>([]);
  let loaded = $state(false);
  let clientId = $state<number | null>(null);
  let from = $state(firstOfMonth());
  let to = $state(todayIso());
  let entries = $state<Entry[]>([]);
  // The client and window the entries on screen belong to. Save CSV uses these, so
  // the file always matches the table, even while the fields hold a window that
  // was refused.
  let shown = $state<{ client: Client; from: string; to: string } | null>(null);
  let error = $state('');
  let copied = $state(false);
  let savedPath = $state('');
  // The chart section's height, which caps the JSON block so the two columns
  // start and end together.
  let chartHeight = $state(0);
  // Counts requests, so a slow answer for an old window can't replace a newer one.
  let latest = 0;

  const totals = $derived(totalsByActivity(entries));
  const total = $derived(totalMinutes(entries));
  const json = $derived(shown ? toJson(shown.client.name, shown.from, shown.to, entries) : '');
  const tokens = $derived(highlightJson(json));

  function tokenStyle(kind: JsonToken['kind']): string {
    if (kind === 'key') return 'color: var(--json-key)';
    if (kind === 'number' || kind === 'string') return 'color: var(--json-value)';
    if (kind === 'punctuation') return 'color: var(--json-punctuation)';
    return '';
  }

  async function refresh() {
    error = '';
    savedPath = '';
    const client = clients.find((c) => c.id === clientId);
    if (!client) return;
    if (!from || !to) {
      error = 'Choose a start date and an end date.';
      return;
    }
    if (to < from) {
      error = "The end date can't be before the start date.";
      return;
    }
    const ticket = ++latest;
    try {
      const rows = await reportEntries(client.id, from, to);
      if (ticket !== latest) return;
      entries = withMinutes(rows);
      shown = { client, from, to };
    } catch (e) {
      if (ticket !== latest) return;
      error = errorMessage(e);
      // The table still belongs to the client on screen, so the dropdown goes back to it.
      if (shown) clientId = shown.client.id;
    }
  }

  onMount(async () => {
    try {
      // The backend lists clients alphabetically, ignoring case, so the first is the default.
      clients = await listClients();
      loaded = true;
    } catch (e) {
      error = errorMessage(e);
      return;
    }
    clientId = clients[0]?.id ?? null;
    await refresh();
  });

  function chooseClient(event: Event) {
    clientId = Number((event.currentTarget as HTMLSelectElement).value);
    return refresh();
  }

  function setStart(event: Event) {
    from = (event.currentTarget as HTMLInputElement).value;
    return refresh();
  }

  function setEnd(event: Event) {
    to = (event.currentTarget as HTMLInputElement).value;
    return refresh();
  }

  async function copy() {
    error = '';
    try {
      await navigator.clipboard.writeText(json);
      copied = true;
      setTimeout(() => (copied = false), 2000);
    } catch {
      error = 'Could not copy the JSON to the clipboard.';
    }
  }

  async function saveCsv() {
    if (!shown || entries.length === 0) return;
    error = '';
    savedPath = '';
    try {
      savedPath = await saveReportCsv(shown.client.id, shown.from, shown.to, toCsv(entries));
    } catch (e) {
      error = errorMessage(e);
    }
  }
</script>

<div class="mx-auto flex h-full max-w-5xl flex-col gap-4 pt-6">
  <h2 class="text-xl font-semibold">{subFeature.name}</h2>

  <div class="flex flex-wrap items-end gap-3">
    <div class="flex min-w-48 flex-col gap-1">
      <span class="text-xs text-muted-foreground">Client</span>
      <select class={fieldClass} aria-label="Client" value={clientId ?? ''} disabled={clients.length === 0} onchange={chooseClient}>
        {#each clients as client (client.id)}
          <option value={client.id}>{client.name}</option>
        {/each}
      </select>
    </div>
    <div class="flex flex-col gap-1">
      <span class="text-xs text-muted-foreground">Start date</span>
      <Input type="date" class="w-auto" aria-label="Start date" value={from} oninput={setStart} disabled={clients.length === 0} />
    </div>
    <div class="flex flex-col gap-1">
      <span class="text-xs text-muted-foreground">End date</span>
      <Input type="date" class="w-auto" aria-label="End date" value={to} oninput={setEnd} disabled={clients.length === 0} />
    </div>
  </div>

  {#if error}
    <p role="alert" class="text-sm text-destructive">{error}</p>
  {/if}

  {#snippet saveButton()}
    <Button data-testid="save-csv" class="self-start" disabled={entries.length === 0 || !shown} onclick={saveCsv}>Save CSV</Button>
  {/snippet}

  <div class="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto pb-2">
    {#if loaded && clients.length === 0}
      <div class="flex flex-col items-center gap-3">
        <p class="pt-6 text-center text-muted-foreground">No clients yet. Add one in Tracker.</p>
        {@render saveButton()}
      </div>
    {:else if shown && entries.length === 0}
      <div class="flex flex-col items-center gap-3">
        <p class="pt-6 text-center text-muted-foreground">No timeblocks for this client in this window.</p>
        {@render saveButton()}
      </div>
    {:else if shown}
      <div class="grid grid-cols-2 items-start gap-6">
        <section aria-label="Report JSON section" class="flex min-w-0 flex-col">
          <div class="relative">
            <pre
              aria-label="Report JSON"
              class="max-h-56 overflow-auto rounded-lg bg-black p-3 pr-24 text-xs leading-relaxed"
              style:max-height={chartHeight ? `${chartHeight}px` : undefined}
            >{#each tokens as token, index (index)}<span style={tokenStyle(token.kind)}>{token.text}</span>{/each}</pre>
            <div class="absolute top-2 right-2 flex items-center gap-2">
              <!-- The key colour is chosen against black, which the theme's accent
                   text is not. -->
              {#if copied}<span class="text-sm" style="color: var(--json-key)">Copied</span>{/if}
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label="Copy JSON"
                class="text-white hover:bg-white/10 hover:text-white"
                onclick={copy}
              >
                <Clipboard aria-hidden="true" class="size-3.5" />
              </Button>
            </div>
          </div>
        </section>

        <section aria-label="Activity totals" bind:clientHeight={chartHeight} class="flex min-w-0 items-start gap-5">
          <PieChart {totals} />
          <div class="flex min-w-0 flex-1 flex-col gap-3 text-sm">
            <ul aria-label="Totals" class="flex flex-col gap-1.5">
              {#each totals as item, index (item.activity)}
                <li class="flex items-center gap-2">
                  <span
                    aria-hidden="true"
                    class="size-3 shrink-0 rounded-sm"
                    style:background-color={colourFor(index, settings.accent, settings.theme)}
                  ></span>
                  <span class="min-w-0 flex-1 break-words">{item.activity}</span>
                  <span>{formatDuration(item.minutes)}</span>
                  <span class="w-10 text-right text-muted-foreground">{shareLabel(item.minutes / total)}</span>
                </li>
              {/each}
            </ul>
            <p data-testid="overall-total" class="border-t border-border pt-2 font-medium">Total {formatDuration(total)}</p>
            <div class="flex flex-col gap-1">
              {@render saveButton()}
              {#if savedPath}
                <p class="text-sm text-muted-foreground">Saved to {savedPath}</p>
              {/if}
            </div>
          </div>
        </section>
      </div>

      <table aria-label="Entries" class="w-full text-left text-sm">
        <thead class="text-muted-foreground">
          <tr>
            <th class="py-1 pr-3 font-medium">Date</th>
            <th class="py-1 pr-3 font-medium">Start</th>
            <th class="py-1 pr-3 font-medium">End</th>
            <th class="py-1 pr-3 font-medium">Duration</th>
            <th class="py-1 pr-3 font-medium">Activity</th>
            <th class="py-1 font-medium">Description</th>
          </tr>
        </thead>
        <tbody>
          {#each entries as entry, index (index)}
            <tr class="border-t border-border">
              <td class="py-1.5 pr-3">{entry.date}</td>
              <td class="py-1.5 pr-3">{entry.start}</td>
              <td class="py-1.5 pr-3">{entry.end}</td>
              <td class="py-1.5 pr-3">{formatDuration(entry.minutes)}</td>
              <td class="py-1.5 pr-3">{entry.activity}</td>
              <td class="py-1.5 break-words">{entry.description}</td>
            </tr>
          {/each}
        </tbody>
      </table>
    {/if}
  </div>
</div>
