<script lang="ts">
  import { Toaster } from '$lib/components/ui/sonner/index.js';
  import { settings } from '../lib/settings.svelte';
  import Tasks from '../modules/time/Tasks.svelte';
  import type { SubFeature } from '../modules/types';

  // Tasks beside the app's one Toaster, so the discard toast shows where the
  // app shows it.
  let { subFeature }: { subFeature: SubFeature } = $props();
</script>

<Tasks {subFeature} />
<Toaster theme={settings.theme} />
