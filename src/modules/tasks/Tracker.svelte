<script lang="ts">
  import { onMount } from 'svelte';
  import { errorMessage } from '../../lib/errors';
  import ClientsActivitiesPanel from './ClientsActivitiesPanel.svelte';
  import { listActivities, listClients, type Activity, type Client } from './api';
  import type { SubFeature } from '../types';

  let { subFeature }: { subFeature: SubFeature } = $props();

  // Tracker owns the lists, so everything on this screen reads the same ones.
  let clients = $state<Client[]>([]);
  let activities = $state<Activity[]>([]);
  let error = $state('');

  async function reload() {
    try {
      [clients, activities] = await Promise.all([listClients(), listActivities()]);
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

  <div class="min-h-0 flex-1 overflow-y-auto pb-2">
    <ClientsActivitiesPanel {clients} {activities} onchange={reload} />
  </div>
</div>
