import type { Task, TaskInput } from './api';
import { addDays } from './format';

// A task is overdue only when its date is before today. One due earlier today
// is still upcoming, because only the date is compared.
export type DuePill = {
  label: string;
  kind: 'overdue' | 'today' | 'tomorrow' | 'weekday';
};

export type TaskColumns = {
  upcoming: Task[];
  overdue: Task[];
  unplanned: Task[];
};

// The draft the Add and Edit forms hold.
export type TaskDraft = { title: string; description: string; date: string; time: string };

export const blankDraft = (): TaskDraft => ({ title: '', description: '', date: '', time: '' });

export function draftFor(task: Task): TaskDraft {
  return { title: task.title, description: task.description, date: task.date ?? '', time: task.time ?? '' };
}

export function draftToInput(draft: TaskDraft): TaskInput {
  return {
    title: draft.title.trim(),
    description: draft.description.trim() || null,
    date: draft.date || null,
    time: draft.date && draft.time.trim() ? draft.time.trim() : null,
  };
}

// Clearing the date also clears the time, which has no meaning without one.
export function withDate(draft: TaskDraft, date: string): TaskDraft {
  return { ...draft, date, time: date ? draft.time : '' };
}

const timeOf = (task: Task) => task.time ?? '';

// Soonest first. On one date, a task with no time comes before the timed ones,
// and the timed ones run in time order. The sort is stable, so equal tasks keep
// Todoist's order.
function upcomingOrder(a: Task, b: Task): number {
  const byDate = (a.date ?? '').localeCompare(b.date ?? '');
  if (byDate !== 0) return byDate;
  const byTimePresence = Number(timeOf(a) !== '') - Number(timeOf(b) !== '');
  if (byTimePresence !== 0) return byTimePresence;
  return timeOf(a).localeCompare(timeOf(b));
}

// Oldest first. On one date, the untimed tasks come before the timed ones, as
// they do in Upcoming.
function overdueOrder(a: Task, b: Task): number {
  const byDate = (a.date ?? '').localeCompare(b.date ?? '');
  if (byDate !== 0) return byDate;
  const byTimePresence = Number(timeOf(a) !== '') - Number(timeOf(b) !== '');
  if (byTimePresence !== 0) return byTimePresence;
  return timeOf(a).localeCompare(timeOf(b));
}

// Splits Todoist's Inbox into the two columns: Upcoming on the left, and
// Overdue above Unplanned on the right. Unplanned keeps Todoist's order.
export function groupTasks(tasks: Task[], today: string): TaskColumns {
  const dated = tasks.filter((task): task is Task & { date: string } => task.date !== null);
  return {
    upcoming: dated.filter((task) => task.date >= today).sort(upcomingOrder),
    overdue: dated.filter((task) => task.date < today).sort(overdueOrder),
    unplanned: tasks.filter((task) => task.date === null),
  };
}

// The whole days from one YYYY-MM-DD to another. Counting in UTC avoids a clock
// change adding or losing a day.
function daysBetween(from: string, to: string): number {
  return Math.round(
    (new Date(`${to}T00:00:00Z`).getTime() - new Date(`${from}T00:00:00Z`).getTime()) / 86_400_000,
  );
}

const weekdayName = (date: string) =>
  new Intl.DateTimeFormat('en-GB', { weekday: 'long', timeZone: 'UTC' }).format(new Date(`${date}T00:00:00Z`));

// The pill a task shows in place of its date, or null for a task due 7 or more
// days away and for one with no date at all.
export function duePill(task: Task, today: string): DuePill | null {
  if (!task.date) return null;
  if (task.date < today) return { label: 'Overdue', kind: 'overdue' };
  if (task.date === today) return { label: 'Today', kind: 'today' };
  if (task.date === addDays(today, 1)) return { label: 'Tomorrow', kind: 'tomorrow' };

  const days = daysBetween(today, task.date);
  if (days >= 2 && days <= 6) return { label: weekdayName(task.date), kind: 'weekday' };
  return null;
}
