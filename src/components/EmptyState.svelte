<script lang="ts">
  import type { SubFeature } from '../modules/types';

  let { subFeature }: { subFeature: SubFeature } = $props();
</script>

<div class="flex h-full flex-col items-center justify-center gap-3 text-center">
  <subFeature.icon aria-hidden="true" class="size-12 text-muted-foreground" />
  <h2 class="text-xl font-semibold">{subFeature.name}</h2>
  <p class="text-sm text-muted-foreground">Nothing here yet.</p>
</div>
