import { describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/svelte';
import WeekList from './WeekList.svelte';
import type { Timeblock } from './api';

const block = (over: Partial<Timeblock> = {}): Timeblock => ({
  id: 1,
  client_id: 1,
  client: 'Acme Ltd',
  activity_id: 1,
  activity: 'Design',
  date: '2026-10-14',
  start: '09:00',
  end: '10:30',
  description: 'Wrote the brief',
  ...over,
});

const days = () => screen.queryAllByRole('heading').map((h) => h.textContent);

describe('WeekList', () => {
  it('says when the week has nothing on it', () => {
    render(WeekList, { props: { timeblocks: [], onblock: vi.fn() } });

    expect(screen.getByText('No timeblocks this week.')).toBeTruthy();
  });

  it('groups the week by day, in date order', () => {
    render(WeekList, {
      props: {
        timeblocks: [
          block({ id: 1, date: '2026-10-14', start: '09:00' }),
          block({ id: 2, date: '2026-10-12', start: '09:00' }),
          block({ id: 3, date: '2026-10-12', start: '14:00' }),
        ],
        onblock: vi.fn(),
      },
    });

    expect(days()).toEqual(['Monday 12 October 2026', 'Wednesday 14 October 2026']);
    const monday = within(screen.getByRole('group', { name: 'Monday 12 October 2026' }));
    expect(monday.getAllByRole('button')).toHaveLength(2);
  });

  it('shows the day, the times, the length, the description, the activity and the client', () => {
    render(WeekList, { props: { timeblocks: [block()], onblock: vi.fn() } });

    const row = screen.getByRole('button', { name: /Design for Acme Ltd/ });
    const text = row.textContent ?? '';
    for (const part of ['09:00 to 10:30', '1 h 30 min', 'Wrote the brief', 'Design', 'Acme Ltd']) expect(text).toContain(part);
  });

  it('keeps a weekend day, because the list covers the whole week', () => {
    render(WeekList, { props: { timeblocks: [block({ date: '2026-10-18' })], onblock: vi.fn() } });

    expect(days()).toEqual(['Sunday 18 October 2026']);
  });

  it('calls back with the row that was clicked', () => {
    const onblock = vi.fn();
    render(WeekList, { props: { timeblocks: [block()], onblock } });

    screen.getByRole('button', { name: /Design for Acme Ltd/ }).click();

    expect(onblock.mock.calls[0][0].id).toBe(1);
  });
});