<script lang="ts">
  import ChevronLeft from '@lucide/svelte/icons/chevron-left';
  import ChevronRight from '@lucide/svelte/icons/chevron-right';
  import { Button } from '$lib/components/ui/button/index.js';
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
  <Button
    variant="ghost"
    size="icon-sm"
    aria-label="Previous week"
    title="Previous week"
    class="text-muted-foreground hover:text-foreground"
    onclick={() => onchange(addDays(monday, -7))}
  >
    <ChevronLeft aria-hidden="true" class="size-5" />
  </Button>

  <Button variant="ghost" size="sm" title="Go to this week" onclick={() => onchange(mondayOf(today))}>
    {label}
  </Button>

  <Button
    variant="ghost"
    size="icon-sm"
    aria-label="Next week"
    title="Next week"
    class="text-muted-foreground hover:text-foreground"
    onclick={() => onchange(addDays(monday, 7))}
  >
    <ChevronRight aria-hidden="true" class="size-5" />
  </Button>
</div>
