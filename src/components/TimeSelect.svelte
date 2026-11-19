<script lang="ts">
  import Clock from '@lucide/svelte/icons/clock';
  import { tick, untrack } from 'svelte';
  import { Popover } from 'bits-ui';
  import { Input } from '$lib/components/ui/input/index.js';
  import { nextQuarterHour, parseTime } from '../modules/time/format';

  // A time field that takes free typing and opens an hour and a quarter-hour
  // wheel. It reports every change as text, and leaves the parent to decide what
  // to save, so an invalid time can hold up the form's save.
  let {
    value = '',
    disabled = false,
    label = 'Time',
    invalid = $bindable(false),
    onchange,
  }: {
    value?: string;
    disabled?: boolean;
    label?: string;
    invalid?: boolean;
    onchange?: (value: string) => void;
  } = $props();

  const HOURS = Array.from({ length: 24 }, (_, hour) => hour);
  const QUARTERS = [0, 15, 30, 45];
  const two = (n: number) => String(n).padStart(2, '0');

  let text = $state(untrack(() => value));
  // The last value this component sent, so a change from the parent (clearing
  // the date clears the time) can be told apart from our own report.
  let sent = untrack(() => value);
  let open = $state(false);
  let hours = $state(0);
  let minutes = $state(0);
  let wheel = $state<'hours' | 'minutes'>('hours');
  let hoursBox = $state<HTMLElement | null>(null);
  let minutesBox = $state<HTMLElement | null>(null);

  $effect(() => {
    if (value === sent) return;
    sent = value;
    text = value;
    invalid = false;
  });

  function report(next: string) {
    sent = next;
    onchange?.(next);
  }

  // The text becomes HH:MM when it can, and the error stays up until it can.
  function commit() {
    const parsed = parseTime(text);
    if (parsed === null) {
      invalid = true;
      return;
    }
    invalid = false;
    text = parsed;
    report(parsed);
  }

  // The wheels start on the typed time, or on the next quarter hour when the
  // field is empty. A minute that is not a quarter starts on the quarter below.
  function openWheels() {
    const [hour, minute] = (parseTime(text) || nextQuarterHour()).split(':').map(Number);
    hours = hour;
    minutes = Math.floor(minute / 15) * 15;
    wheel = 'hours';
    open = true;
    showSelected();
  }

  function pick() {
    const next = `${two(hours)}:${two(minutes)}`;
    text = next;
    invalid = false;
    report(next);
    open = false;
  }

  function focusWheel() {
    (wheel === 'hours' ? hoursBox : minutesBox)?.focus();
  }

  function turn(step: number) {
    if (wheel === 'hours') hours = (hours + step + HOURS.length) % HOURS.length;
    else minutes = (minutes + step * 15 + 60) % 60;
    showSelected();
  }

  // Keeps the selected option inside the 10rem list, so hour 22 is not hidden
  // below the fold. jsdom has no scrollIntoView, hence the optional call.
  function showSelected() {
    tick().then(() => {
      for (const box of [hoursBox, minutesBox]) {
        box
          ?.querySelector<HTMLElement>('[aria-selected="true"]')
          ?.scrollIntoView?.({ block: 'nearest' });
      }
    });
  }

  // The arrow keys would otherwise change the app's screen from the window
  // handler, so every key the selector uses stays here.
  function onkeydown(event: KeyboardEvent) {
    event.stopPropagation();
    if (event.key === 'Escape') {
      event.preventDefault();
      open = false;
      return;
    }
    if (event.key === 'Enter') {
      event.preventDefault();
      pick();
      return;
    }
    if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
      event.preventDefault();
      turn(event.key === 'ArrowUp' ? -1 : 1);
      return;
    }
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault();
      wheel = wheel === 'hours' ? 'minutes' : 'hours';
      focusWheel();
    }
  }
</script>

<div class="flex flex-col gap-1">
  <div class="flex items-center gap-1">
    <Input
      class="w-24"
      aria-label={label}
      aria-invalid={invalid}
      placeholder="HH:MM"
      inputmode="numeric"
      maxlength="5"
      {disabled}
      value={text}
      oninput={(event) => {
        text = event.currentTarget.value;
        invalid = false;
        report(text);
      }}
      onblur={commit}
    />
    <Popover.Root bind:open onOpenChange={(next) => next && openWheels()}>
      <Popover.Trigger
        aria-label="Pick time"
        {disabled}
        class="grid size-7 shrink-0 cursor-pointer place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:pointer-events-none disabled:opacity-50"
      >
        <Clock aria-hidden="true" class="size-4" />
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          side="bottom"
          align="start"
          sideOffset={6}
          class="z-50 flex gap-2 rounded-xl border border-border bg-popover p-2 text-popover-foreground shadow-lg"
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            wheel = 'hours';
            hoursBox?.focus();
          }}
          {onkeydown}
        >
          <div
            bind:this={hoursBox}
            role="listbox"
            aria-label="Hours"
            tabindex="0"
            class="h-40 w-14 overflow-y-auto rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {#each HOURS as hour (hour)}
              <button
                type="button"
                role="option"
                tabindex="-1"
                aria-selected={hour === hours}
                onclick={() => {
                  hours = hour;
                  wheel = 'minutes';
                  focusWheel();
                }}
                class="block w-full cursor-pointer rounded px-2 py-1 text-center text-sm {hour === hours
                  ? 'bg-primary text-primary-foreground'
                  : 'hover:bg-muted'}"
              >
                {two(hour)}
              </button>
            {/each}
          </div>
          <div
            bind:this={minutesBox}
            role="listbox"
            aria-label="Minutes"
            tabindex="0"
            class="h-40 w-14 overflow-y-auto rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {#each QUARTERS as minute (minute)}
              <button
                type="button"
                role="option"
                tabindex="-1"
                aria-selected={minute === minutes}
                onclick={() => {
                  minutes = minute;
                  pick();
                }}
                class="block w-full cursor-pointer rounded px-2 py-1 text-center text-sm {minute === minutes
                  ? 'bg-primary text-primary-foreground'
                  : 'hover:bg-muted'}"
              >
                {two(minute)}
              </button>
            {/each}
          </div>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  </div>
  {#if invalid}
    <p class="text-xs text-destructive">Enter a time such as 09:30.</p>
  {/if}
</div>
