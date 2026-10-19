<script lang="ts">
  import { settings } from '../../lib/settings.svelte';
  import type { AccentId } from '../../lib/accents';
  import type { ThemeId } from '../../themes';
  import { arcPath, colourFor, pieSlices, shareLabel, type Total } from './reports';

  let {
    totals,
    accent,
    theme,
  }: { totals: Total[]; accent?: AccentId; theme?: ThemeId } = $props();

  const slices = $derived(pieSlices(totals));
  // The user's choice unless a test names one, and reactive so a change of
  // accent repaints the pie without a reload.
  const chosenAccent = $derived(accent ?? settings.accent);
  const chosenTheme = $derived(theme ?? settings.theme);
  const SIZE = 200;
</script>

<svg viewBox="0 0 {SIZE} {SIZE}" role="img" aria-label="Time by activity" class="size-48 shrink-0">
  {#each slices as slice, index (slice.activity)}
    <path
      data-testid="slice"
      data-share={slice.share}
      d={arcPath(SIZE / 2, SIZE / 2, SIZE / 2 - 4, slice.startAngle, slice.endAngle)}
      fill={colourFor(index, chosenAccent, chosenTheme)}
      stroke="var(--background)"
      stroke-width="1.5"
    >
      <title>{`${slice.activity} ${shareLabel(slice.share)}`}</title>
    </path>
  {/each}
</svg>
