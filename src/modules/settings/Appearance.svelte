<script lang="ts">
  import Check from '@lucide/svelte/icons/check';
  import { themes, type ThemeId } from '../../themes';
  import { accents, type AccentId } from '../../lib/accents';
  import { settings } from '../../lib/settings.svelte';
  import type { SubFeature } from '../types';

  let { subFeature }: { subFeature: SubFeature } = $props();

  // The change shows at once. A failed save only means it won't survive a
  // restart, so it is logged rather than undone.
  const logFailure = (error: unknown) => console.error('Could not save settings', error);
  const chooseTheme = (id: ThemeId) => settings.setTheme(id).catch(logFailure);
  const chooseAccent = (id: AccentId) => settings.setAccent(id).catch(logFailure);
</script>

<div class="mx-auto flex max-w-xl flex-col gap-10 pt-10">
  <h2 class="text-xl font-semibold">{subFeature.name}</h2>

  <section class="flex flex-col gap-3">
    <h3 id="theme-label" class="text-sm font-medium text-muted-foreground">Theme</h3>
    <!-- One button per theme in src/themes, so new themes appear here on their own. -->
    <div role="group" aria-labelledby="theme-label" class="inline-flex w-fit gap-1 rounded-lg bg-card p-1">
      {#each themes as theme (theme.id)}
        {@const chosen = settings.theme === theme.id}
        <button
          type="button"
          aria-pressed={chosen}
          class={['rounded-md px-5 py-1.5 text-sm', chosen ? 'btn-primary' : 'text-muted-foreground hover:text-foreground']}
          onclick={() => chooseTheme(theme.id)}
        >
          {theme.name}
        </button>
      {/each}
    </div>
  </section>

  <section class="flex flex-col gap-3">
    <h3 id="accent-label" class="text-sm font-medium text-muted-foreground">Accent colour</h3>
    <div role="group" aria-labelledby="accent-label" class="flex flex-wrap gap-3">
      {#each accents as accent (accent.id)}
        {@const chosen = settings.accent === accent.id}
        <button
          type="button"
          aria-label={accent.name}
          aria-pressed={chosen}
          title={accent.name}
          class={[
            'flex size-9 items-center justify-center rounded-full',
            chosen && 'ring-2 ring-foreground ring-offset-2 ring-offset-background',
          ]}
          style:background-color={accent.hex}
          onclick={() => chooseAccent(accent.id)}
        >
          {#if chosen}
            <Check aria-hidden="true" class="size-5 text-white" />
          {/if}
        </button>
      {/each}
    </div>
  </section>
</div>
