<script lang="ts">
  import { arcPath, colourFor, pieSlices, shareLabel, type Total } from './reports';

  let { totals }: { totals: Total[] } = $props();

  const slices = $derived(pieSlices(totals));
  const SIZE = 200;
</script>

<svg viewBox="0 0 {SIZE} {SIZE}" role="img" aria-label="Time by activity" class="size-48 shrink-0">
  {#each slices as slice, index (slice.activity)}
    <path
      data-testid="slice"
      data-share={slice.share}
      d={arcPath(SIZE / 2, SIZE / 2, SIZE / 2 - 4, slice.startAngle, slice.endAngle)}
      fill={colourFor(index)}
      stroke="var(--window-bg-color)"
      stroke-width="1.5"
    >
      <title>{`${slice.activity} ${shareLabel(slice.share)}`}</title>
    </path>
  {/each}
</svg>
