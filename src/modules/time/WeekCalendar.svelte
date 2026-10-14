<script lang="ts">
  import { blockStyle, calendarHeight, toPixels, weekDays } from './calendar';
  import { longDate } from './format';
  import type { Timeblock } from './api';

  // One column per day, Monday to Friday, with the week's timeblocks in the day
  // they belong to. Later sub-issues add the draft block and the edge handles.
  let {
    monday,
    timeblocks,
    onblock,
    onslot,
  }: {
    monday: string;
    timeblocks: Timeblock[];
    onblock: (block: Timeblock) => void;
    onslot: (date: string, minutes: number) => void;
  } = $props();

  const days = $derived(weekDays(monday));
  const hours = Array.from({ length: 24 }, (_, hour) => hour);

  const blocksOf = (date: string) => timeblocks.filter((block) => block.date === date);
  const name = (block: Timeblock) => `${block.activity} for ${block.client}, ${block.start} to ${block.end}`;

  // The hour line's height, which is also one hour of the grid.
  const hourHeight = $derived(`${toPixels(60)}px`);
</script>

<div aria-label="Calendar" class="flex min-h-0 flex-1 flex-col gap-1">
  <div class="flex shrink-0 gap-1 pr-1">
    <div class="w-10 shrink-0"></div>
    {#each days as date (date)}
      <div class="min-w-0 flex-1 text-center text-xs text-dim">{longDate(date).split(' ')[0]}</div>
    {/each}
  </div>

  <div class="min-h-0 flex-1 overflow-y-auto pr-1">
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
          aria-label="Day {date}, {longDate(date)}"
          class="relative min-w-0 flex-1 border-l border-border"
          onclick={() => onslot(date, 0)}
          onkeydown={(event) => {
            if (event.key === 'Enter' || event.key === ' ') onslot(date, 0);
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
        </div>
      {/each}
    </div>
  </div>
</div>