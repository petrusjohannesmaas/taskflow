<script lang="ts">
  import {
    blockStyle,
    calendarHeight,
    dragRange,
    hourScrollTop,
    minutesOf,
    pixelsToMinutes,
    resizeRange,
    STEP_MINUTES,
    toPixels,
    weekDays,
  } from './calendar';
  import { longDate, minutesOfDay } from './format';
  import type { Timeblock } from './api';

  // One column per day, Monday to Friday, with the week's timeblocks in the day
  // they belong to. A click on an empty slot is a draft the modal takes over,
  // and `draft` is that unsaved block while the modal is open. A drag over the
  // empty slots draws a block of the length dragged, and a drag on an edge
  // handle of a block changes its times. `live` is the run the timer is on,
  // which is drawn but never stored.
  let {
    monday,
    timeblocks,
    thisWeek = false,
    draft = null,
    live = null,
    onblock,
    onslot,
    ondraw,
    onresize,
    onlivestart,
  }: {
    monday: string;
    timeblocks: Timeblock[];
    thisWeek?: boolean;
    draft?: { date: string; start: string; end: string } | null;
    live?: { date: string; start: string; end: string; description: string } | null;
    onblock: (block: Timeblock) => void;
    onslot: (date: string, minutes: number) => void;
    ondraw: (date: string, start: string, end: string) => void;
    onresize: (block: Timeblock, start: string, end: string) => void;
    onlivestart: (start: string) => void;
  } = $props();

  // The scrolling column, scrolled to the last whole hour when this week's
  // calendar appears. Another week keeps whatever position it had.
  let scroller = $state<HTMLDivElement>();
  // The Monday while this week is shown, otherwise null. The effect reads it,
  // so going back to this week runs the scroll again.
  const scrollWeek = $derived(thisWeek ? monday : null);
  $effect(() => {
    if (!scrollWeek || !scroller) return;
    scroller.scrollTop = hourScrollTop(minutesOfDay());
  });

  const days = $derived(weekDays(monday));
  const hours = Array.from({ length: 24 }, (_, hour) => hour);

  const blocksOf = (date: string) => timeblocks.filter((block) => block.date === date);
  const name = (block: Timeblock) => `${block.activity} for ${block.client}, ${block.start} to ${block.end}`;

  // The hour line's height, which is also one hour of the grid.
  const hourHeight = $derived(`${toPixels(60)}px`);

  // What the pointer is doing while it is down: drawing a new block over the
  // empty slots of a day, or moving one edge of a block that is stored.
  type Drag =
    | { kind: 'draw'; date: string; from: number; to: number }
    | { kind: 'edge'; date: string; block: Timeblock; edge: 'top' | 'bottom'; minutes: number }
    | { kind: 'live'; date: string; start: string; end: string; minutes: number };
  let drag = $state<Drag | null>(null);
  // A click that ends a drag belongs to that drag, so it must not open a
  // second draft or the modal as well.
  let dragged = $state(false);

  // The draft on screen, which is the one being dragged while a drag is running
  // and the one the modal has open the rest of the time.
  const shownDraft = $derived(drag?.kind === 'draw' ? { date: drag.date, ...dragRange(drag.from, drag.to) } : draft);

  // The times a block is drawn at, which are its stored ones unless one of its
  // edges is being dragged.
  function times(block: Timeblock) {
    return drag?.kind === 'edge' && drag.block.id === block.id
      ? resizeRange(block.start, block.end, drag.edge, drag.minutes)
      : block;
  }

  // The minutes of the day a pointer landed on, measured from the top of its column.
  function minutesAt(event: MouseEvent | PointerEvent): number {
    const column = event.currentTarget as HTMLElement;
    return pixelsToMinutes(event.clientY - column.getBoundingClientRect().top);
  }

  // The column takes the pointer, so the drag keeps coming when it leaves it.
  // A pointer that was made up, such as one a test sends, has nothing to take
  // and the browser refuses, which is not an error worth stopping for.
  function capture(column: HTMLElement, pointerId: number) {
    try {
      column.setPointerCapture(pointerId);
    } catch {
      // No pointer to capture.
    }
  }

  function startDrag(event: PointerEvent, date: string) {
    const target = event.target as HTMLElement;
    const handle = target.closest<HTMLElement>('[data-edge]');
    dragged = false;
    // A press on the body of a block is for opening it, not for drawing over it.
    if (!handle && target.closest('[data-block]')) return;
    capture(event.currentTarget as HTMLElement, event.pointerId);
    const minutes = minutesAt(event);
    if (handle) {
      if (live && target.closest('[data-live]')) {
        drag = { kind: 'live', date, start: live.start, end: live.end, minutes };
        return;
      }
      const block = timeblocks.find((one) => one.id === Number(handle.dataset.block));
      if (!block) return;
      drag = { kind: 'edge', date, block, edge: handle.dataset.edge === 'top' ? 'top' : 'bottom', minutes };
      return;
    }
    drag = { kind: 'draw', date, from: minutes, to: minutes };
  }

  function moveDrag(event: PointerEvent, date: string) {
    if (drag?.date !== date) return;
    const minutes = minutesAt(event);
    drag = drag.kind === 'draw' ? { ...drag, to: minutes } : { ...drag, minutes };
  }

  function endDrag(event: PointerEvent, date: string) {
    const done = drag;
    drag = null;
    if (done?.date !== date) return;
    const minutes = minutesAt(event);
    if (done.kind === 'live') {
      // The click that follows a dragged start belongs to the drag, and a run's
      // end follows the clock rather than a pointer.
      dragged = true;
      const range = resizeRange(done.start, done.end, 'top', minutes);
      if (range.start !== done.start) onlivestart(range.start);
      return;
    }
    if (done.kind === 'edge') {
      // The click that follows a dragged edge belongs to the drag, so it must
      // not open the modal as well.
      dragged = true;
      const range = resizeRange(done.block.start, done.block.end, done.edge, minutes);
      // An edge that hardly moved changes nothing, so nothing is saved.
      if (range.start !== done.block.start || range.end !== done.block.end) onresize(done.block, range.start, range.end);
      return;
    }
    const range = dragRange(done.from, minutes);
    // A press that hardly moved is a click, and the click that follows it draws
    // the half-hour draft.
    if (minutesOf(range.end) - minutesOf(range.start) <= STEP_MINUTES) return;
    dragged = true;
    ondraw(done.date, range.start, range.end);
  }

  // Whether this click is the end of a drag that has already been finished.
  function afterDrag(): boolean {
    if (!dragged) return false;
    dragged = false;
    return true;
  }
</script>

<div aria-label="Calendar" class="flex min-h-0 flex-1 flex-col gap-1">
  <div class="flex shrink-0 gap-1 pr-1">
    <div class="w-10 shrink-0"></div>
    {#each days as date (date)}
      <div class="min-w-0 flex-1 text-center text-xs text-muted-foreground">{longDate(date).split(' ')[0]}</div>
    {/each}
  </div>

  <div class="min-h-0 flex-1 overflow-y-auto pr-1" bind:this={scroller} data-scroll>
    <div class="relative flex" style="height: {calendarHeight()}px">
      <div class="w-10 shrink-0">
        {#each hours as hour (hour)}
          <div class="relative text-xs text-muted-foreground" style="height: {hourHeight}">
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
          onpointerdown={(event) => startDrag(event, date)}
          onpointermove={(event) => moveDrag(event, date)}
          onpointerup={(event) => endDrag(event, date)}
          onclick={(event) => {
            // The blocks stop the click, so this only ever sees an empty slot.
            event.stopPropagation();
            if (afterDrag()) return;
            onslot(date, minutesAt(event));
          }}
        >
          {#each hours as hour (hour)}
            <div class="border-t border-border/60" style="height: {hourHeight}"></div>
          {/each}

          {#each blocks as block (block.id)}
            {@const box = blockStyle(times(block).start, times(block).end)}
            <button
              type="button"
              data-block={block.id}
              aria-label={name(block)}
              class="absolute right-1 left-1 overflow-hidden rounded-md border border-border bg-card px-1.5 py-0.5 text-left text-xs hover:bg-background"
              style="top: {box.top}px; height: {box.height}px"
              onclick={(event) => {
                event.stopPropagation();
                if (afterDrag()) return;
                onblock(block);
              }}
            >
              <span class="block truncate font-medium">{block.activity}</span>
              <span class="block truncate text-muted-foreground">{block.client}</span>
              {#each ['top', 'bottom'] as edge (edge)}
                <span
                  data-edge={edge}
                  data-block={block.id}
                  class="absolute inset-x-0 h-1.5 cursor-ns-resize {edge === 'top' ? 'top-0' : 'bottom-0'}"
                ></span>
              {/each}
            </button>
          {/each}

          {#if live && live.date === date}
            {@const box = blockStyle(live.start, live.end)}
            <div
              data-live
              data-testid="live"
              aria-label="Running timer, {live.description}, {live.start} to {live.end}"
              class="absolute right-1 left-1 overflow-hidden rounded-md border border-accent-text bg-primary/40 px-1.5 py-0.5 text-xs"
              style="top: {box.top}px; height: {box.height}px"
            >
              <span class="block truncate">{live.description}</span>
              <span data-live data-edge="top" class="absolute inset-x-0 top-0 h-1.5 cursor-ns-resize"></span>
            </div>
          {/if}

          {#if shownDraft && shownDraft.date === date}
            {@const box = blockStyle(shownDraft.start, shownDraft.end)}
            <div
              data-testid="draft"
              aria-label="New timeblock, {shownDraft.start} to {shownDraft.end}"
              class="pointer-events-none absolute right-1 left-1 overflow-hidden rounded-md border border-dashed border-accent-text bg-primary/20 px-1.5 py-0.5 text-xs"
              style="top: {box.top}px; height: {box.height}px"
            >
              <span class="block truncate">{shownDraft.start} to {shownDraft.end}</span>
            </div>
          {/if}
        </div>
      {/each}
    </div>
  </div>
</div>