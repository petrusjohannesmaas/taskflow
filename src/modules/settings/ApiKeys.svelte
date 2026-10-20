<script lang="ts">
  import { onMount } from 'svelte';
  import { Button } from '$lib/components/ui/button/index.js';
  import { Input } from '$lib/components/ui/input/index.js';
  import { errorMessage } from '../../lib/errors';
  import { removeTodoistKey, saveTodoistKey, todoistKeyStatus } from './api';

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

<section class="flex flex-col gap-3">
  <h3 id="todoist-key-label" class="text-sm font-medium text-muted-foreground">Todoist API key</h3>

  {#if saved === true}
    <div class="flex items-center gap-3">
      <p class="text-sm">Key saved</p>
      <Button variant="secondary" disabled={busy} onclick={remove}>Remove</Button>
    </div>
  {:else if saved === false}
    <form class="flex gap-3" onsubmit={save}>
      <Input
        type="password"
        class="min-w-0 flex-1"
        aria-label="Todoist API key"
        autocomplete="off"
        spellcheck="false"
        placeholder="Paste your Todoist API key"
        bind:value={key}
      />
      <Button type="submit" disabled={busy || !key.trim()}>Save</Button>
    </form>
  {/if}

  {#if error}
    <p role="alert" class="text-sm text-destructive">{error}</p>
  {/if}

  {#if saved === null && error}
    <Button variant="secondary" class="self-start" onclick={loadStatus}>Retry</Button>
  {/if}
</section>
