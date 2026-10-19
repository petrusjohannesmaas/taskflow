<script lang="ts">
  import { onMount } from 'svelte';
  import { errorMessage } from '../../lib/errors';
  import { removeTodoistKey, saveTodoistKey, todoistKeyStatus } from './api';
  import type { SubFeature } from '../types';

  let { subFeature }: { subFeature: SubFeature } = $props();

  // `saved` stays null until the backend has answered. The key itself never
  // comes back from the backend, and the field is cleared as soon as the save
  // call returns.
  let saved = $state<boolean | null>(null);
  let key = $state('');
  let error = $state('');
  let busy = $state(false);

  async function loadStatus() {
    error = '';
    try {
      saved = (await todoistKeyStatus()).saved;
    } catch (e) {
      error = errorMessage(e);
    }
  }

  onMount(loadStatus);

  async function save(event: SubmitEvent) {
    event.preventDefault();
    if (busy || !key.trim()) return;
    busy = true;
    error = '';
    try {
      await saveTodoistKey(key.trim());
      saved = true;
    } catch (e) {
      error = errorMessage(e);
    } finally {
      key = '';
      busy = false;
    }
  }

  async function remove() {
    if (busy) return;
    busy = true;
    error = '';
    try {
      await removeTodoistKey();
      saved = false;
    } catch (e) {
      error = errorMessage(e);
    } finally {
      busy = false;
    }
  }
</script>

<div class="mx-auto flex max-w-xl flex-col gap-10 pt-10">
  <h2 class="text-xl font-semibold">{subFeature.name}</h2>

  <section class="flex flex-col gap-3">
    <h3 id="todoist-key-label" class="text-sm font-medium text-muted-foreground">Todoist</h3>

    {#if saved === true}
      <div class="flex items-center gap-3">
        <p class="text-sm">Key saved</p>
        <button type="button" class="rounded-md bg-card px-4 py-1.5 text-sm" disabled={busy} onclick={remove}>
          Remove
        </button>
      </div>
    {:else if saved === false}
      <form class="flex gap-3" onsubmit={save}>
        <input
          type="password"
          class="input min-w-0 flex-1"
          aria-label="Todoist API key"
          autocomplete="off"
          spellcheck="false"
          placeholder="Paste your Todoist API key"
          bind:value={key}
        />
        <button type="submit" class="btn-primary rounded-md px-4 py-1.5 text-sm disabled:opacity-50" disabled={busy || !key.trim()}>
          Save
        </button>
      </form>
    {/if}

    {#if error}
      <p role="alert" class="text-sm text-red-500">{error}</p>
    {/if}

    {#if saved === null && error}
      <button type="button" class="self-start rounded-md bg-card px-4 py-1.5 text-sm" onclick={loadStatus}>Retry</button>
    {/if}
  </section>
</div>
