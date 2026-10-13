<script lang="ts">
  import { onMount } from 'svelte';
  import type { Snippet } from 'svelte';
  import { errorMessage } from '../../lib/errors';
  import { loadVaultPath, pickDatabase, saveVaultPath } from '../../lib/platform';
  import { openVault, searchEntries, unlockVault, vaultStatus } from './api';
  import type { EntrySummary } from './api';
  import type { SubFeature } from '../types';

  type Props = {
    subFeature: SubFeature;
    // Hands over every entry once the vault is unlocked.
    onunlock: (entries: EntrySummary[]) => void;
    children: Snippet;
  };

  let { subFeature, onunlock, children }: Props = $props();

  let path = $state('');
  let opened = $state(false);
  let unlocked = $state(false);
  let password = $state('');
  let error = $state('');
  let busy = $state(false);

  let fileName = $derived(path.split(/[\\/]/).pop() || path);

  async function openFile(file: string) {
    await openVault(file);
    path = file;
    opened = true;
  }

  onMount(async () => {
    try {
      const status = await vaultStatus();

      // The backend keeps the vault between screens, and each sub-feature
      // builds this gate again when it is chosen.
      if (status.path) {
        path = status.path;
        opened = true;
        if (status.unlocked) {
          onunlock(await searchEntries(''));
          unlocked = true;
        }
        return;
      }

      // A fresh launch has no vault open, so reopen the file from last time.
      const saved = await loadVaultPath();
      if (saved) await openFile(saved);
    } catch (e) {
      error = errorMessage(e);
    }
  });

  async function choose() {
    if (busy) return;
    busy = true;
    error = '';
    try {
      const picked = await pickDatabase();
      if (!picked) return;

      await openFile(picked);
      await saveVaultPath(picked);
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
      password = '';
      busy = false;
    }
  }
</script>

{#if !opened}
  <div class="mx-auto flex max-w-xl flex-col gap-4 pt-10">
    <h2 class="text-xl font-semibold">{subFeature.name}</h2>

    <p class="text-sm text-dim">Choose your KeePass database to get started.</p>

    <button type="button" class="btn-primary self-start rounded-md px-4 py-1.5 text-sm disabled:opacity-50" disabled={busy} onclick={choose}>
      Choose file
    </button>

    {#if error}
      <p role="alert" class="text-sm text-red-500">{error}</p>
    {/if}
  </div>
{:else if !unlocked}
  <div class="mx-auto flex max-w-xl flex-col gap-4 pt-10">
    <h2 class="text-xl font-semibold">{subFeature.name}</h2>

    <p class="text-sm text-dim" title={path}>{fileName}</p>

    <form class="flex flex-col gap-2" onsubmit={unlock}>
      <label for="vault-password" class="text-sm font-medium text-dim">Master password</label>
      <input
        id="vault-password"
        type="password"
        class="input w-full"
        autocomplete="off"
        spellcheck="false"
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

    <button type="button" class="self-start text-xs text-dim underline disabled:opacity-50" disabled={busy} onclick={choose}>
      Choose another file
    </button>
  </div>
{:else}
  {@render children()}
{/if}
