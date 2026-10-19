import { describe, expect, it } from 'vitest';
import { duePill, groupTasks } from './tasks';
import type { Task } from './api';

const task = (over: Partial<Task> = {}): Task => ({
  id: 't1',
  title: 'A task',
  description: '',
  date: null,
  time: null,
  ...over,
});

const titles = (tasks: Task[]) => tasks.map((t) => t.title);

describe('groupTasks', () => {
  it('puts the tasks due today or later in Upcoming, soonest first', () => {
    const columns = groupTasks(
      [
        task({ id: '1', title: 'In ten days', date: '2026-10-24' }),
        task({ id: '2', title: 'Today', date: '2026-10-14' }),
        task({ id: '3', title: 'Tomorrow', date: '2026-10-15' }),
      ],
      '2026-10-14',
    );

    expect(titles(columns.upcoming)).toEqual(['Today', 'Tomorrow', 'In ten days']);
    expect(columns.overdue).toEqual([]);
    expect(columns.unplanned).toEqual([]);
  });

  it('puts the tasks before today in Overdue, oldest first, and keeps one due earlier today in Upcoming', () => {
    const columns = groupTasks(
      [
        task({ id: '1', title: 'Yesterday', date: '2026-10-13' }),
        task({ id: '2', title: 'Last week', date: '2026-10-07' }),
        task({ id: '3', title: 'Earlier today', date: '2026-10-14', time: '09:00' }),
      ],
      '2026-10-14',
    );

    expect(titles(columns.overdue)).toEqual(['Last week', 'Yesterday']);
    expect(titles(columns.upcoming)).toEqual(['Earlier today']);
  });

  it('puts the tasks with no date in Unplanned, in the order Todoist returned them', () => {
    const columns = groupTasks(
      [
        task({ id: '1', title: 'Second in Todoist', date: null }),
        task({ id: '2', title: 'Today', date: '2026-10-14' }),
        task({ id: '3', title: 'First in Todoist', date: null }),
      ],
      '2026-10-14',
    );

    expect(titles(columns.unplanned)).toEqual(['Second in Todoist', 'First in Todoist']);
  });

  it('puts the untimed tasks first on one date, then the timed ones by time', () => {
    const columns = groupTasks(
      [
        task({ id: '1', title: 'At noon', date: '2026-10-15', time: '12:00' }),
        task({ id: '2', title: 'No time', date: '2026-10-15' }),
        task({ id: '3', title: 'At nine', date: '2026-10-15', time: '09:00' }),
      ],
      '2026-10-14',
    );

    expect(titles(columns.upcoming)).toEqual(['No time', 'At nine', 'At noon']);
  });

  it('keeps Todoist order for two tasks with the same date and the same time', () => {
    const columns = groupTasks(
      [
        task({ id: '1', title: 'First', date: '2026-10-15', time: '09:00' }),
        task({ id: '2', title: 'Second', date: '2026-10-15', time: '09:00' }),
      ],
      '2026-10-14',
    );

    expect(titles(columns.upcoming)).toEqual(['First', 'Second']);
  });

  it('handles a month end and a year end', () => {
    const month = groupTasks(
      [
        task({ id: '1', title: 'Next month', date: '2026-11-01' }),
        task({ id: '2', title: 'This month', date: '2026-10-31' }),
      ],
      '2026-10-31',
    );
    expect(titles(month.upcoming)).toEqual(['This month', 'Next month']);

    const year = groupTasks(
      [
        task({ id: '3', title: 'Next year', date: '2027-01-01' }),
        task({ id: '4', title: 'New Year', date: '2026-12-31' }),
      ],
      '2026-12-31',
    );
    expect(titles(year.upcoming)).toEqual(['New Year', 'Next year']);
  });

  it('is empty for an empty Inbox', () => {
    expect(groupTasks([], '2026-10-14')).toEqual({ upcoming: [], overdue: [], unplanned: [] });
  });
});

describe('duePill', () => {
  const today = '2026-10-14';

  it('marks a task before today Overdue', () => {
    expect(duePill(task({ date: '2026-10-13' }), today)).toEqual({ label: 'Overdue', kind: 'overdue' });
    expect(duePill(task({ date: '2025-12-31', time: '09:00' }), today)).toEqual({ label: 'Overdue', kind: 'overdue' });
  });

  it('marks today and tomorrow', () => {
    expect(duePill(task({ date: '2026-10-14', time: '09:00' }), today)).toEqual({ label: 'Today', kind: 'today' });
    expect(duePill(task({ date: '2026-10-15' }), today)).toEqual({ label: 'Tomorrow', kind: 'tomorrow' });
  });

  it('names the weekday for days 2 to 6 from today', () => {
    expect(duePill(task({ date: '2026-10-16' }), today)).toEqual({ label: 'Friday', kind: 'weekday' });
    expect(duePill(task({ date: '2026-10-20' }), today)).toEqual({ label: 'Tuesday', kind: 'weekday' });
  });

  it('has no pill for day 7 or later, or for no date', () => {
    expect(duePill(task({ date: '2026-10-21' }), today)).toBeNull();
    expect(duePill(task({ date: '2027-01-01' }), today)).toBeNull();
    expect(duePill(task({ date: null }), today)).toBeNull();
  });

  it('works across a month end and a year end', () => {
    expect(duePill(task({ date: '2027-01-01' }), '2026-12-31')).toEqual({ label: 'Tomorrow', kind: 'tomorrow' });
    expect(duePill(task({ date: '2027-01-02' }), '2026-12-31')).toEqual({ label: 'Saturday', kind: 'weekday' });
  });
});
