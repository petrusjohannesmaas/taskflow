<script lang="ts">
  import type { Component } from 'svelte';
  import { loadIcon } from '$lib/icons';

  let { name, size = 18 }: { name: string; size?: number } = $props();

  let Icon = $state<Component | null>(null);

  $effect(() => {
    const wanted = name;
    let live = true;
    void loadIcon(wanted).then((found) => {
      if (live) Icon = found;
    });
    return () => {
      live = false;
    };
  });
</script>

{#if Icon}
  <Icon {size} />
{/if}
