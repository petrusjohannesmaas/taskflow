<script lang="ts">
  import { onMount } from 'svelte';
  import type { Snippet } from 'svelte';
  import { errorMessage } from '../../lib/errors';
  import { openVault, searchEntries, unlockVault, vaultStatus } from './api';
  import type { EntrySummary } from './api';
  import type { SubFeature } from '../types';

  type Props = {
    subFeature: SubFeature;
    // Hands over every entry once the vault is open, so the screen can show them.
    onunlock: (entries: EntrySummary[]) => void;
    children: Snippet;
  };

  let { subFeature, onunlock, children }: Props = $props();

  // The last used path comes back from the backend, so opening a file is a
  // one-time step rather than something to repeat every launch.
  let path = $state('');
  let hasVault = $state(false);
  let unlocked = $state(false);
  let password = $state('');
  let error = $state('');
  let busy = $state(false);

  onMount(async () => {
    try {
      const status = await vaultStatus();
      path = status.path;
      hasVault = Boolean(status.path);

      // The backend keeps the vault unlocked between screens, and this screen
      // is rebuilt each time its sub-feature is chosen. Without this the user
      // would be asked for the password again on every switch.
      if (status.unlocked) {
        onunlock(await searchEntries(''));
        unlocked = true;
      }
    } catch (e) {
      error = errorMessage(e);
    }
  });

  async function open(event: SubmitEvent) {
    event.preventDefault();
    if (busy || !path.trim()) return;
    busy = true;
    error = '';
    try {
      await openVault(path.trim());
      hasVault = true;
      password = '';
    } catch (e) {
      error = errorMessage(e);
    } finally {
      busy = false;
    }
  }

  async function unlock(event: SubmitEvent) {
    event.preventDefault();
    if (busy) return;
    busy = true;
    error = '';
    try {
      onunlock(await unlockVault(password));
      unlocked = true;
    } catch (e) {
      error = errorMessage(e);
    } finally {
      // The password is dropped as soon as the vault answers, either way.
      password = '';
      busy = false;
    }
  }
</script>

{#if !hasVault}
  <div class="mx-auto flex max-w-xl flex-col gap-6 pt-10">
    <h2 class="text-xl font-semibold">{subFeature.name}</h2>

    <form class="flex flex-col gap-2" onsubmit={open}>
      <label for="vault-path" class="text-sm font-medium text-dim">KeePass database</label>
      <input
        id="vault-path"
        class="input w-full"
        autocomplete="off"
        spellcheck="false"
        placeholder="/home/you/Passwords.kdbx"
        bind:value={path}
      />
      <button type="submit" class="btn-primary self-start rounded-md px-4 py-1.5 text-sm disabled:opacity-50" disabled={busy || !path.trim()}>
        {busy ? 'Opening…' : 'Open'}
      </button>
    </form>

    {#if error}
      <p role="alert" class="text-sm text-red-500">{error}</p>
    {/if}
  </div>
{:else if !unlocked}
  <div class="mx-auto flex max-w-xl flex-col gap-4 pt-10">
    <h2 class="text-xl font-semibold">{subFeature.name}</h2>

    <form class="flex flex-col gap-2" onsubmit={unlock}>
      <label for="vault-password" class="text-sm font-medium text-dim">Master password</label>
      <input
        id="vault-password"
        type="password"
        class="input w-full"
        autocomplete="off"
        spellcheck="false"
        placeholder="Unlock {path.split('/').pop()}"
        bind:value={password}
      />
      <button type="submit" class="btn-primary self-start rounded-md px-4 py-1.5 text-sm disabled:opacity-50" disabled={busy || !password}>
        {busy ? 'Unlocking…' : 'Unlock'}
      </button>
      {#if busy}
        <p class="text-xs text-dim">Deriving the key, which can take a moment.</p>
      {/if}
    </form>

    {#if error}
      <p role="alert" class="text-sm text-red-500">{error}</p>
    {/if}

    <button type="button" class="self-start text-xs text-dim underline" onclick={() => { hasVault = false; error = ''; }}>
      Use another file
    </button>
  </div>
{:else}
  {@render children()}
{/if}