<script lang="ts">
  import ArrowLeft from '@lucide/svelte/icons/arrow-left';
  import SettingsIcon from '@lucide/svelte/icons/settings';
  import { Button } from '$lib/components/ui/button/index.js';
  import Logo from './Logo.svelte';

  // The header of both areas: the logo on the left, the page's one level-1
  // heading in the middle, and the one way out of the area on the right. Time
  // holds Settings, and Settings holds Back.
  let {
    title,
    titleId,
    onsettings,
    onback,
  }: { title: string; titleId: string; onsettings?: () => void; onback?: () => void } = $props();
</script>

<header class="grid shrink-0 grid-cols-[1fr_auto_1fr] items-center px-6 pt-5" data-testid="app-header">
  <div class="justify-self-start">
    <Logo />
  </div>

  <h1 id={titleId} class="min-w-0 truncate text-center text-xl font-semibold">{title}</h1>

  {#if onback}
    <Button
      variant="ghost"
      size="sm"
      aria-label="Back"
      class="justify-self-end gap-1.5 text-muted-foreground hover:text-foreground"
      onclick={onback}
    >
      <ArrowLeft aria-hidden="true" class="size-4" />
      <span>Back</span>
    </Button>
  {:else if onsettings}
    <Button
      variant="ghost"
      size="sm"
      aria-label="Settings"
      class="justify-self-end gap-1.5 text-muted-foreground hover:text-foreground"
      onclick={onsettings}
    >
      <SettingsIcon aria-hidden="true" class="size-4" />
      <span>Settings</span>
    </Button>
  {/if}
</header>
