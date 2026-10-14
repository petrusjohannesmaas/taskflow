import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/svelte';
import WeekCalendar from './WeekCalendar.svelte';
import { toPixels } from './calendar';
import type { Timeblock } from './api';

const block = (over: Partial<Timeblock> = {}): Timeblock => ({
  id: 1,
  client_id: 1,
  client: 'Acme Ltd',
  activity_id: 1,
  activity: 'Design',
  date: '2026-10-14',
  start: '09:00',
  end: '10:00',
  description: 'Wrote the brief',
  ...over,
});

// The block on screen for a day, or nothing.
const inColumn = (date: string) => {
  const column = screen.queryByRole('group', { name: new RegExp(date) });
  return column ? [...column.querySelectorAll('button')] : [];
};

describe('WeekCalendar', () => {
  it('shows Monday to Friday of the week', () => {
    render(WeekCalendar, { props: { monday: '2026-10-12', timeblocks: [], onblock: vi.fn(), onslot: vi.fn() } });

    for (const date of ['2026-10-12', '2026-10-13', '2026-10-14', '2026-10-15', '2026-10-16']) {
      expect(screen.getByRole('group', { name: new RegExp(date) })).toBeTruthy();
    }
    expect(screen.queryByRole('group', { name: /2026-10-17/ })).toBeNull();
  });

  it('puts a block in its own day column, at its times', () => {
    render(WeekCalendar, { props: { monday: '2026-10-12', timeblocks: [block()], onblock: vi.fn(), onslot: vi.fn() } });

    const [shown] = inColumn('2026-10-14');
    expect(shown.getAttribute('aria-label')).toBe('Design for Acme Ltd, 09:00 to 10:00');
    expect(shown.style.top).toBe(`${toPixels(540)}px`);
    expect(shown.style.height).toBe(`${toPixels(60)}px`);
  });

  it('leaves a weekend block out, because the calendar is Monday to Friday', () => {
    render(WeekCalendar, { props: { monday: '2026-10-12', timeblocks: [block({ date: '2026-10-17' })], onblock: vi.fn(), onslot: vi.fn() } });

    expect(screen.queryByRole('button', { name: /Design for Acme Ltd/ })).toBeNull();
  });

  it('draws two blocks that overlap in the same column', () => {
    render(WeekCalendar, {
      props: {
        monday: '2026-10-12',
        timeblocks: [block({ id: 1, start: '09:00', end: '11:00' }), block({ id: 2, start: '10:00', end: '12:00' })],
        onblock: vi.fn(),
        onslot: vi.fn(),
      },
    });

    expect(inColumn('2026-10-14')).toHaveLength(2);
  });

  it('names each block by its activity, client and times', () => {
    render(WeekCalendar, {
      props: { monday: '2026-10-12', timeblocks: [block({ id: 3, activity: 'Review', client: 'Beta', start: '13:00', end: '13:30' })], onblock: vi.fn(), onslot: vi.fn() },
    });

    expect(screen.getByRole('button', { name: 'Review for Beta, 13:00 to 13:30' })).toBeTruthy();
  });

  it('calls back with the block that was clicked', () => {
    const onblock = vi.fn();
    render(WeekCalendar, { props: { monday: '2026-10-12', timeblocks: [block()], onblock, onslot: vi.fn() } });

    screen.getByRole('button', { name: /Design for Acme Ltd/ }).click();

    expect(onblock.mock.calls[0][0].id).toBe(1);
  });
});