<script lang="ts">
  import EmptyState from '../../components/EmptyState.svelte';
  import type { SubFeature } from '../types';

  let { subFeature }: { subFeature: SubFeature } = $props();
</script>

<EmptyState {subFeature} />
