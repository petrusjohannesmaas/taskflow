<script lang="ts">
  import { onMount } from 'svelte';
  import { errorMessage } from '../../lib/errors';
  import ClientsActivitiesPanel from './ClientsActivitiesPanel.svelte';
  import TimeblockForm from './TimeblockForm.svelte';
  import TimeblockList from './TimeblockList.svelte';
  import { listActivities, listClients, listTimeblocks, type Activity, type Client, type Timeblock } from './api';
  import type { SubFeature } from '../types';

  let { subFeature }: { subFeature: SubFeature } = $props();

  // Tracker owns the lists, so everything on this screen reads the same ones.
  let clients = $state<Client[]>([]);
  let activities = $state<Activity[]>([]);
  let timeblocks = $state<Timeblock[]>([]);
  let error = $state('');

  // The backend now reads a window of days. The week views that replace this
  // screen ask for one week, so this wide window only bridges the gap.
  const EVERY_DAY = { from: '1970-01-01', to: '2999-12-31' };

  async function reload() {
    try {
      [clients, activities, timeblocks] = await Promise.all([
        listClients(),
        listActivities(),
        listTimeblocks(EVERY_DAY.from, EVERY_DAY.to),
      ]);
      error = '';
    } catch (e) {
      error = errorMessage(e);
    }
  }

  onMount(reload);
</script>

<div class="mx-auto flex h-full max-w-5xl flex-col gap-5 pt-6">
  <h2 class="text-xl font-semibold">{subFeature.name}</h2>

  {#if error}
    <p role="alert" class="text-sm text-red-500">{error}</p>
  {/if}

  <div class="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)_16rem] gap-6">
    <div class="flex min-h-0 flex-col gap-5 overflow-y-auto pr-1 pb-2">
      <TimeblockForm {clients} {activities} onsaved={reload} />
      <TimeblockList {timeblocks} {clients} {activities} onchange={reload} />
    </div>
    <div class="min-h-0 overflow-y-auto pb-2">
      <ClientsActivitiesPanel {clients} {activities} onchange={reload} />
    </div>
  </div>
</div>
