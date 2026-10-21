<script lang="ts">
  import AppHeader from '../../components/AppHeader.svelte';
  import ApiKeys from './ApiKeys.svelte';
  import Appearance from './Appearance.svelte';
  import Update from './Update.svelte';
  import { settings } from './index';

  let { onback }: { onback: () => void } = $props();
</script>

<section class="relative flex h-screen w-screen flex-col bg-background text-foreground" aria-labelledby="settings-title" data-testid="settings-page">
  <AppHeader title={settings.title} titleId="settings-title" {onback} />

  <div class="min-h-0 flex-1 overflow-y-auto px-6 pb-6">
    <div class="mx-auto flex max-w-xl flex-col gap-8 pt-4">
      <Appearance />
      <ApiKeys />
      <Update />
    </div>
  </div>
</section>
