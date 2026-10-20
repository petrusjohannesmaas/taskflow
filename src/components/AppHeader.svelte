<script lang="ts">
  import ArrowLeft from '@lucide/svelte/icons/arrow-left';
  import SettingsIcon from '@lucide/svelte/icons/settings';
  import { Button } from '$lib/components/ui/button/index.js';
  import Logo from './Logo.svelte';

  // The header of both areas: the logo on the left, and the one way out of the
  // area on the right. Time holds Settings, and Settings holds Back.
  let { onsettings, onback }: { onsettings?: () => void; onback?: () => void } = $props();
</script>

<header class="flex shrink-0 items-center justify-between px-6 pt-5" data-testid="app-header">
  <Logo />

  {#if onback}
    <Button
      variant="ghost"
      size="sm"
      aria-label="Back"
      class="gap-1.5 text-muted-foreground hover:text-foreground"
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
      class="gap-1.5 text-muted-foreground hover:text-foreground"
      onclick={onsettings}
    >
      <SettingsIcon aria-hidden="true" class="size-4" />
      <span>Settings</span>
    </Button>
  {/if}
</header>
