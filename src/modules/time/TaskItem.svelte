<script lang="ts">
  import Check from '@lucide/svelte/icons/check';
  import Pencil from '@lucide/svelte/icons/pencil';
  import Trash2 from '@lucide/svelte/icons/trash-2';
  import { Badge } from '$lib/components/ui/badge/index.js';
  import { Button } from '$lib/components/ui/button/index.js';
  import { Card } from '$lib/components/ui/card/index.js';
  import { Input } from '$lib/components/ui/input/index.js';
  import type { Task } from './api';
  import { duePill, withDate, type DuePill, type TaskDraft } from './tasks';

  // One task row. The form state belongs to the screen, so the row only reports
  // each change and lets the screen decide what to save.
  let {
    task,
    today,
    busy,
    editing,
    draft,
    onstartedit,
    oncancel,
    onedit,
    onsave,
    oncomplete,
    ondelete,
  }: {
    task: Task;
    today: string;
    busy: boolean;
    editing: boolean;
    draft: TaskDraft;
    onstartedit: () => void;
    oncancel: () => void;
    onedit: (draft: TaskDraft) => void;
    onsave: (event: SubmitEvent) => void;
    oncomplete: () => void;
    ondelete: () => void;
  } = $props();

  const pill = $derived(duePill(task, today));

  // The three kinds take their colours from the chosen accent. Overdue is the
  // fixed red, and the weekday pill is an outline so it stays quieter.
  function pillStyle(kind: DuePill['kind']): string {
    if (kind === 'overdue') return 'background-color: var(--pill-overdue-bg); color: var(--pill-overdue-fg)';
    if (kind === 'today') return 'background-color: var(--pill-today-bg); color: var(--pill-today-fg)';
    if (kind === 'tomorrow') return 'background-color: var(--pill-tomorrow-bg); color: var(--pill-tomorrow-fg)';
    return `background-color: var(--pill-weekday-bg); color: var(--pill-weekday-fg); border-color: var(--pill-weekday-fg)`;
  }
</script>

<li>
  <Card size="sm" class="p-3">
    {#if editing}
      <form class="flex flex-wrap items-end gap-2" novalidate onsubmit={onsave}>
        <Input
          class="min-w-48 flex-[2]"
          aria-label="Edit title"
          value={draft.title}
          oninput={(event) => onedit({ ...draft, title: event.currentTarget.value })}
        />
        <Input
          class="min-w-40 flex-1"
          aria-label="Edit description"
          value={draft.description}
          oninput={(event) => onedit({ ...draft, description: event.currentTarget.value })}
        />
        <Input
          type="date"
          class="w-auto"
          aria-label="Edit date"
          value={draft.date}
          oninput={(event) => onedit(withDate(draft, event.currentTarget.value))}
        />
        <Input
          class="w-24"
          aria-label="Edit time"
          placeholder="HH:MM"
          inputmode="numeric"
          maxlength="5"
          pattern="[0-2][0-9]:[0-5][0-9]"
          disabled={!draft.date}
          value={draft.time}
          oninput={(event) => onedit({ ...draft, time: event.currentTarget.value })}
        />
        <Button type="submit" disabled={busy}>Save</Button>
        <Button type="button" variant="secondary" onclick={oncancel}>Cancel</Button>
      </form>
    {:else}
      <div class="flex items-start gap-3">
        <Button
          variant="outline"
          size="icon-xs"
          aria-label="Mark {task.title} done"
          title="Mark done"
          class="mt-0.5 shrink-0 rounded-full text-muted-foreground"
          disabled={busy}
          onclick={oncomplete}
        >
          <Check aria-hidden="true" class="size-4" />
        </Button>
        <div class="min-w-0 flex-1">
          <p class="font-medium break-words">{task.title}</p>
          {#if task.description}
            <p class="text-sm text-muted-foreground break-words">{task.description}</p>
          {/if}
          {#if pill || task.date}
            <p class="flex items-center gap-1.5 text-xs text-muted-foreground">
              {#if pill}
                <Badge
                  variant={pill.kind === 'weekday' ? 'outline' : 'default'}
                  class="whitespace-nowrap"
                  style={pillStyle(pill.kind)}
                >
                  {pill.label}
                </Badge>
              {:else}
                <span>{task.date}</span>
              {/if}
              {#if task.time}<span>{task.time}</span>{/if}
            </p>
          {/if}
        </div>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="Edit {task.title}"
          title="Edit"
          class="text-muted-foreground hover:text-foreground"
          disabled={busy}
          onclick={onstartedit}
        >
          <Pencil aria-hidden="true" class="size-4" />
        </Button>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="Delete {task.title}"
          title="Delete"
          class="text-muted-foreground hover:text-destructive"
          disabled={busy}
          onclick={ondelete}
        >
          <Trash2 aria-hidden="true" class="size-4" />
        </Button>
      </div>
    {/if}
  </Card>
</li>
