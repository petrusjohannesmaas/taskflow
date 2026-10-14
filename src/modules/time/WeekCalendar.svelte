<script lang="ts">
  import { blockStyle, calendarHeight, pixelsToMinutes, toPixels, weekDays } from './calendar';
  import { longDate } from './format';
  import type { Timeblock } from './api';

  // One column per day, Monday to Friday, with the week's timeblocks in the day
  // they belong to. A click on an empty slot is a draft the modal takes over,
  // and `draft` is that unsaved block while the modal is open. The later
  // sub-issue adds the edge handles.
  let {
    monday,
    timeblocks,
    draft = null,
    onblock,
    onslot,
  }: {
    monday: string;
    timeblocks: Timeblock[];
    draft?: { date: string; start: string; end: string } | null;
    onblock: (block: Timeblock) => void;
    onslot: (date: string, minutes: number) => void;
  } = $props();

  const days = $derived(weekDays(monday));
  const hours = Array.from({ length: 24 }, (_, hour) => hour);

  const blocksOf = (date: string) => timeblocks.filter((block) => block.date === date);
  const name = (block: Timeblock) => `${block.activity} for ${block.client}, ${block.start} to ${block.end}`;

  // The hour line's height, which is also one hour of the grid.
  const hourHeight = $derived(`${toPixels(60)}px`);

  // The minutes of the day a pointer landed on, measured from the top of its column.
  function minutesAt(event: MouseEvent): number {
    const column = event.currentTarget as HTMLElement;
    return pixelsToMinutes(event.clientY - column.getBoundingClientRect().top);
  }
</script>

<div aria-label="Calendar" class="flex min-h-0 flex-1 flex-col gap-1">
  <div class="flex shrink-0 gap-1 pr-1">
    <div class="w-10 shrink-0"></div>
    {#each days as date (date)}
      <div class="min-w-0 flex-1 text-center text-xs text-dim">{longDate(date).split(' ')[0]}</div>
    {/each}
  </div>

  <div class="min-h-0 flex-1 overflow-y-auto pr-1" data-scroll>
    <div class="relative flex" style="height: {calendarHeight()}px">
      <div class="w-10 shrink-0">
        {#each hours as hour (hour)}
          <div class="relative text-xs text-dim" style="height: {hourHeight}">
            {#if hour > 0}
              <span class="absolute -top-2 right-2">{String(hour).padStart(2, '0')}:00</span>
            {/if}
          </div>
        {/each}
      </div>

      {#each days as date (date)}
        {@const blocks = blocksOf(date)}
        <div
          role="group"
          data-date={date}
          aria-label="Day {date}, {longDate(date)}"
          class="relative min-w-0 flex-1 cursor-crosshair border-l border-border"
          onclick={(event) => {
            // The blocks stop the click, so this only ever sees an empty slot.
            onslot(date, minutesAt(event));
          }}
        >
          {#each hours as hour (hour)}
            <div class="border-t border-border/60" style="height: {hourHeight}"></div>
          {/each}

          {#each blocks as block (block.id)}
            {@const box = blockStyle(block.start, block.end)}
            <button
              type="button"
              aria-label={name(block)}
              class="absolute right-1 left-1 overflow-hidden rounded-md border border-border bg-card px-1.5 py-0.5 text-left text-xs hover:bg-window"
              style="top: {box.top}px; height: {box.height}px"
              onclick={(event) => {
                event.stopPropagation();
                onblock(block);
              }}
            >
              <span class="block truncate font-medium">{block.activity}</span>
              <span class="block truncate text-dim">{block.client}</span>
            </button>
          {/each}

          {#if draft && draft.date === date}
            {@const box = blockStyle(draft.start, draft.end)}
            <div
              data-testid="draft"
              aria-label="New timeblock, {draft.start} to {draft.end}"
              class="pointer-events-none absolute right-1 left-1 overflow-hidden rounded-md border border-dashed border-accent-color bg-accent-bg/20 px-1.5 py-0.5 text-xs"
              style="top: {box.top}px; height: {box.height}px"
            >
              <span class="block truncate">{draft.start} to {draft.end}</span>
            </div>
          {/if}
        </div>
      {/each}
    </div>
  </div>
</div>