<script lang="ts">
  import { groupByDay } from './calendar';
  import { formatDuration, longDate, minutesBetween } from './format';
  import type { Timeblock } from './api';

  // The whole week, Monday to Sunday, grouped by day. A day with nothing on it
  // is left out, so the list is only as long as the work.
  let { timeblocks, onblock }: { timeblocks: Timeblock[]; onblock: (block: Timeblock) => void } = $props();

  const groups = $derived(groupByDay(timeblocks));
</script>

{#if groups.length === 0}
  <p class="text-sm text-muted-foreground">No timeblocks this week.</p>
{:else}
  <ul aria-label="Week" class="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto pr-1 pb-2">
    {#each groups as group (group.date)}
      <li role="group" aria-label={longDate(group.date)} data-date={group.date} class="flex flex-col gap-2">
        <h3 class="text-xs font-medium text-muted-foreground">{longDate(group.date)}</h3>
        <ul class="flex flex-col gap-2">
          {#each group.blocks as block (block.id)}
            <li>
              <button
                type="button"
                aria-label="{block.activity} for {block.client}, {block.start} to {block.end}"
                class="flex w-full flex-col gap-0.5 rounded-lg border border-border bg-card p-3 text-left hover:bg-background"
                onclick={() => onblock(block)}
              >
                <span class="text-sm">
                  <span>{block.start} to {block.end}</span>
                  <span class="text-accent-text">{formatDuration(minutesBetween(block.start, block.end))}</span>
                </span>
                {#if block.description}
                  <span class="text-sm break-words">{block.description}</span>
                {/if}
                <span class="text-sm text-muted-foreground">{block.activity} for {block.client}</span>
              </button>
            </li>
          {/each}
        </ul>
      </li>
    {/each}
  </ul>
{/if}