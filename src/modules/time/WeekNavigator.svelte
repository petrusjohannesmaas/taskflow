<script lang="ts">
  import ChevronLeft from '@lucide/svelte/icons/chevron-left';
  import ChevronRight from '@lucide/svelte/icons/chevron-right';
  import { addDays } from './format';
  import { mondayOf, weekLabel } from './calendar';

  // The week on screen is its Monday. The label is also the way back to this
  // week, whichever week is showing.
  let {
    monday,
    today,
    onchange,
  }: { monday: string; today: string; onchange: (monday: string) => void } = $props();

  const label = $derived(weekLabel(monday, today));
</script>

<div aria-label="Week navigator" class="flex items-center justify-between gap-3">
  <button
    type="button"
    aria-label="Previous week"
    title="Previous week"
    class="rounded-md p-1.5 text-muted-foreground hover:bg-card hover:text-foreground"
    onclick={() => onchange(addDays(monday, -7))}
  >
    <ChevronLeft aria-hidden="true" class="size-5" />
  </button>

  <button
    type="button"
    title="Go to this week"
    class="rounded-md px-2 py-1 text-sm font-medium hover:bg-card"
    onclick={() => onchange(mondayOf(today))}
  >
    {label}
  </button>

  <button
    type="button"
    aria-label="Next week"
    title="Next week"
    class="rounded-md p-1.5 text-muted-foreground hover:bg-card hover:text-foreground"
    onclick={() => onchange(addDays(monday, 7))}
  >
    <ChevronRight aria-hidden="true" class="size-5" />
  </button>
</div>