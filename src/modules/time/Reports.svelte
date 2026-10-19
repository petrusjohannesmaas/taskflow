<script lang="ts">
  import { onMount } from 'svelte';
  import { errorMessage } from '../../lib/errors';
  import { listClients, reportEntries, saveReportCsv, type Client } from './api';
  import { formatDuration, todayIso } from './format';
  import PieChart from './PieChart.svelte';
  import {
    colourFor,
    firstOfMonth,
    shareLabel,
    toCsv,
    toJson,
    totalMinutes,
    totalsByActivity,
    withMinutes,
    type Entry,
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
  // Counts requests, so a slow answer for an old window can't replace a newer one.
  let latest = 0;

  const totals = $derived(totalsByActivity(entries));
  const total = $derived(totalMinutes(entries));
  const json = $derived(shown ? toJson(shown.client.name, shown.from, shown.to, entries) : '');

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
      <select class="input" aria-label="Client" value={clientId ?? ''} disabled={clients.length === 0} onchange={chooseClient}>
        {#each clients as client (client.id)}
          <option value={client.id}>{client.name}</option>
        {/each}
      </select>
    </div>
    <div class="flex flex-col gap-1">
      <span class="text-xs text-muted-foreground">Start date</span>
      <input type="date" class="input" aria-label="Start date" value={from} oninput={setStart} disabled={clients.length === 0} />
    </div>
    <div class="flex flex-col gap-1">
      <span class="text-xs text-muted-foreground">End date</span>
      <input type="date" class="input" aria-label="End date" value={to} oninput={setEnd} disabled={clients.length === 0} />
    </div>
    <button
      type="button"
      class="btn-primary ml-auto rounded-md px-4 py-1.5 text-sm disabled:opacity-50"
      disabled={entries.length === 0 || !shown}
      onclick={saveCsv}
    >
      Save CSV
    </button>
  </div>

  {#if error}
    <p role="alert" class="text-sm text-red-500">{error}</p>
  {/if}
  {#if savedPath}
    <p class="text-sm text-muted-foreground">Saved to {savedPath}</p>
  {/if}

  <div class="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto pb-2">
    {#if loaded && clients.length === 0}
      <p class="pt-6 text-center text-muted-foreground">No clients yet. Add one in Tracker.</p>
    {:else if shown && entries.length === 0}
      <p class="pt-6 text-center text-muted-foreground">No timeblocks for this client in this window.</p>
    {:else if shown}
      <div class="grid grid-cols-2 gap-6">
        <section aria-label="Activity totals" class="flex items-start gap-5">
          <PieChart {totals} />
          <div class="flex min-w-0 flex-1 flex-col gap-3 text-sm">
            <ul aria-label="Totals" class="flex flex-col gap-1.5">
              {#each totals as item, index (item.activity)}
                <li class="flex items-center gap-2">
                  <span aria-hidden="true" class="size-3 shrink-0 rounded-sm" style:background-color={colourFor(index)}></span>
                  <span class="min-w-0 flex-1 break-words">{item.activity}</span>
                  <span>{formatDuration(item.minutes)}</span>
                  <span class="w-10 text-right text-muted-foreground">{shareLabel(item.minutes / total)}</span>
                </li>
              {/each}
            </ul>
            <p data-testid="overall-total" class="border-t border-border pt-2 font-medium">Total {formatDuration(total)}</p>
          </div>
        </section>

        <section class="flex min-w-0 flex-col gap-2">
          <div class="flex items-center justify-between">
            <h3 class="text-sm font-medium text-muted-foreground">JSON</h3>
            <div class="flex items-center gap-2">
              {#if copied}<span class="text-sm text-accent-text">Copied</span>{/if}
              <button type="button" class="rounded-md bg-card px-3 py-1 text-sm" onclick={copy}>Copy</button>
            </div>
          </div>
          <pre aria-label="Report JSON" class="max-h-56 overflow-auto rounded-lg border border-border bg-card p-3 text-xs">{json}</pre>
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
