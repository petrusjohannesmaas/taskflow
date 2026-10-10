<script lang="ts">
  import ArrowLeft from '@lucide/svelte/icons/arrow-left';
  import type { ModuleInfo } from '../modules/types';

  let { module, onback }: { module: ModuleInfo; onback: () => void } = $props();
</script>

<section class="flex h-screen w-screen flex-col bg-window text-window-fg" aria-labelledby="module-title">
  <header class="flex items-center justify-between px-6 pt-5">
    <button
      type="button"
      aria-label="Back"
      class="flex items-center gap-2 rounded-md px-3 py-1.5 text-sm text-dim hover:bg-card hover:text-window-fg"
      onclick={onback}
    >
      <ArrowLeft aria-hidden="true" class="size-4" />
      <span>Back</span>
    </button>
    <h1 id="module-title" class="text-2xl font-semibold">{module.title}</h1>
  </header>
</section>
