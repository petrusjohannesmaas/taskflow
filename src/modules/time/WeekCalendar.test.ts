import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/svelte';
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

const columnOf = (date: string) => screen.getByRole('group', { name: new RegExp(date) });

// One edge handle of a block on screen.
const handle = (edge: string) => screen.getByRole('button', { name: /Design for Acme/ }).querySelector(`[data-edge="${edge}"]`)!;

// The calendar with every callback a spy, so a test can read what it asked for.
function calendar(over: Partial<Timeblock>[] = [], props: Record<string, unknown> = {}) {
  const callbacks = { onblock: vi.fn(), onslot: vi.fn(), ondraw: vi.fn(), onresize: vi.fn(), onlivestart: vi.fn() };
  render(WeekCalendar, {
    props: { monday: '2026-10-12', timeblocks: over.map(block), ...callbacks, ...props },
  });
  return callbacks;
}

// A run that is going, drawn the way the tracker draws it.
const live = { date: '2026-10-14', start: '09:00', end: '10:00', description: 'Wrote the brief' };

describe('WeekCalendar', () => {
  it('shows Monday to Friday of the week', () => {    render(WeekCalendar, { props: { monday: '2026-10-12', timeblocks: [], onblock: vi.fn(), onslot: vi.fn(), ondraw: vi.fn(), onresize: vi.fn() } });

    for (const date of ['2026-10-12', '2026-10-13', '2026-10-14', '2026-10-15', '2026-10-16']) {
      expect(screen.getByRole('group', { name: new RegExp(date) })).toBeTruthy();
    }
    expect(screen.queryByRole('group', { name: /2026-10-17/ })).toBeNull();
  });

  it('puts a block in its own day column, at its times', () => {
    render(WeekCalendar, { props: { monday: '2026-10-12', timeblocks: [block()], onblock: vi.fn(), onslot: vi.fn(), ondraw: vi.fn(), onresize: vi.fn() } });

    const [shown] = inColumn('2026-10-14');
    expect(shown.getAttribute('aria-label')).toBe('Design for Acme Ltd, 09:00 to 10:00');
    expect(shown.style.top).toBe(`${toPixels(540)}px`);
    expect(shown.style.height).toBe(`${toPixels(60)}px`);
  });

  it('leaves a weekend block out, because the calendar is Monday to Friday', () => {
    render(WeekCalendar, { props: { monday: '2026-10-12', timeblocks: [block({ date: '2026-10-17' })], onblock: vi.fn(), onslot: vi.fn(), ondraw: vi.fn(), onresize: vi.fn() } });

    expect(screen.queryByRole('button', { name: /Design for Acme Ltd/ })).toBeNull();
  });

  it('draws two blocks that overlap in the same column', () => {
    render(WeekCalendar, {
      props: {
        monday: '2026-10-12',
        timeblocks: [block({ id: 1, start: '09:00', end: '11:00' }), block({ id: 2, start: '10:00', end: '12:00' })],
        onblock: vi.fn(),
        onslot: vi.fn(),
        ondraw: vi.fn(),
        onresize: vi.fn(),
      },
    });

    expect(inColumn('2026-10-14')).toHaveLength(2);
  });

  it('names each block by its activity, client and times', () => {
    render(WeekCalendar, {
      props: { monday: '2026-10-12', timeblocks: [block({ id: 3, activity: 'Review', client: 'Beta', start: '13:00', end: '13:30' })], onblock: vi.fn(), onslot: vi.fn(), ondraw: vi.fn(), onresize: vi.fn() },
    });

    expect(screen.getByRole('button', { name: 'Review for Beta, 13:00 to 13:30' })).toBeTruthy();
  });

  it('calls back with the block that was clicked', () => {
    const onblock = vi.fn();
    render(WeekCalendar, { props: { monday: '2026-10-12', timeblocks: [block()], onblock, onslot: vi.fn(), ondraw: vi.fn(), onresize: vi.fn() } });

    screen.getByRole('button', { name: /Design for Acme Ltd/ }).click();

    expect(onblock.mock.calls[0][0].id).toBe(1);
  });

  it('calls back with the slot that was clicked', () => {
    const onslot = vi.fn();
    render(WeekCalendar, { props: { monday: '2026-10-12', timeblocks: [], onblock: vi.fn(), onslot, ondraw: vi.fn(), onresize: vi.fn() } });

    fireEvent.click(columnOf('2026-10-14'), { clientY: 547 });

    expect(onslot).toHaveBeenCalledWith('2026-10-14', 547);
  });

  it('draws a block as the pointer is dragged, and hands it over when let go', () => {
    const { ondraw, onslot } = calendar();
    const column = columnOf('2026-10-14');

    fireEvent.pointerDown(column, { clientY: 547, pointerId: 1 });
    fireEvent.pointerMove(column, { clientY: 600, pointerId: 1 });

    // The block being drawn is on screen before it is saved.
    expect(screen.getByTestId('draft').textContent).toContain('09:05 to 10:00');

    fireEvent.pointerUp(column, { clientY: 600, pointerId: 1 });

    expect(ondraw).toHaveBeenCalledWith('2026-10-14', '09:05', '10:00');
    expect(screen.queryByTestId('draft')).toBeNull();
    expect(onslot).not.toHaveBeenCalled();
  });

  it('draws the same block whichever way the pointer went', () => {
    const { ondraw } = calendar();
    const column = columnOf('2026-10-14');

    fireEvent.pointerDown(column, { clientY: 600, pointerId: 1 });
    fireEvent.pointerUp(column, { clientY: 540, pointerId: 1 });

    expect(ondraw).toHaveBeenCalledWith('2026-10-14', '09:00', '10:00');
  });

  it('counts a press and a release without movement as a click', () => {
    const { ondraw, onslot } = calendar();
    const column = columnOf('2026-10-14');

    fireEvent.pointerDown(column, { clientY: 547, pointerId: 1 });
    fireEvent.pointerUp(column, { clientY: 547, pointerId: 1 });
    // The browser sends a click of its own once the pointer is up.
    fireEvent.click(column, { clientY: 547 });

    expect(ondraw).not.toHaveBeenCalled();
    expect(onslot).toHaveBeenCalledWith('2026-10-14', 547);
  });

  it('draws nothing when a block is dragged over', () => {
    const { ondraw, onresize } = calendar([{}]);
    const shown = screen.getByRole('button', { name: /Design for Acme/ });

    fireEvent.pointerDown(shown, { clientY: 550, pointerId: 1 });
    fireEvent.pointerMove(columnOf('2026-10-14'), { clientY: 700, pointerId: 1 });
    fireEvent.pointerUp(columnOf('2026-10-14'), { clientY: 700, pointerId: 1 });

    expect(ondraw).not.toHaveBeenCalled();
    expect(onresize).not.toHaveBeenCalled();
  });

  it('shows a block at its dragged times while the edge is moving', () => {
    const { onresize } = calendar([{}]);

    fireEvent.pointerDown(handle('bottom'), { clientY: 600, pointerId: 1 });
    fireEvent.pointerMove(columnOf('2026-10-14'), { clientY: 663, pointerId: 1 });

    expect(screen.getByRole('button', { name: /Design for Acme/ }).style.height).toBe(`${toPixels(125)}px`);

    fireEvent.pointerUp(columnOf('2026-10-14'), { clientY: 663, pointerId: 1 });

    expect(onresize).toHaveBeenCalledTimes(1);
    expect(onresize.mock.calls[0].slice(1)).toEqual(['09:00', '11:05']);
  });

  it('keeps a block one step long when its bottom edge is dragged past its start', () => {
    const { onresize } = calendar([{}]);

    fireEvent.pointerDown(handle('bottom'), { clientY: 600, pointerId: 1 });
    fireEvent.pointerUp(columnOf('2026-10-14'), { clientY: 300, pointerId: 1 });

    expect(onresize.mock.calls[0].slice(1)).toEqual(['09:00', '09:05']);
  });

  it('moves a start with the top edge and leaves the end alone', () => {
    const { onresize } = calendar([{}]);

    fireEvent.pointerDown(handle('top'), { clientY: 540, pointerId: 1 });
    fireEvent.pointerUp(columnOf('2026-10-14'), { clientY: 477, pointerId: 1 });

    expect(onresize.mock.calls[0].slice(1)).toEqual(['07:55', '10:00']);
  });

  it('leaves the modal closed after a dragged edge, because the click belongs to the drag', () => {
    const { onblock } = calendar([{}]);

    fireEvent.pointerDown(handle('bottom'), { clientY: 600, pointerId: 1 });
    fireEvent.pointerUp(columnOf('2026-10-14'), { clientY: 660, pointerId: 1 });
    fireEvent.click(screen.getByRole('button', { name: /Design for Acme/ }), { clientY: 660 });

    expect(onblock).not.toHaveBeenCalled();
  });

  it('draws a running timer on the day it is in, and nowhere else', () => {
    const { onlivestart } = calendar([], { live });

    const shown = screen.getByTestId('live');
    expect(shown.getAttribute('aria-label')).toBe('Running timer, Wrote the brief, 09:00 to 10:00');
    expect(columnOf('2026-10-14').contains(shown)).toBe(true);
    expect(shown.style.top).toBe(`${toPixels(540)}px`);
    expect(shown.style.height).toBe(`${toPixels(60)}px`);
    expect(onlivestart).not.toHaveBeenCalled();
  });

  it('leaves a running timer out of a week it is not in', () => {
    calendar([], { live: { ...live, date: '2026-10-19' } });

    expect(screen.queryByTestId('live')).toBeNull();
  });

  it('moves a run\'s start with its top edge, and gives it no bottom edge', () => {
    const { onlivestart } = calendar([], { live });
    const shown = screen.getByTestId('live');
    const top = shown.querySelector('[data-edge="top"]')!;

    expect(shown.querySelectorAll('[data-edge]')).toHaveLength(1);

    fireEvent.pointerDown(top, { clientY: 540, pointerId: 1 });
    fireEvent.pointerUp(columnOf('2026-10-14'), { clientY: 480, pointerId: 1 });

    expect(onlivestart).toHaveBeenCalledWith('08:00');
  });

  it('leaves a run\'s start alone when its edge hardly moves', () => {
    const { onlivestart } = calendar([], { live });

    fireEvent.pointerDown(screen.getByTestId('live').querySelector('[data-edge="top"]')!, { clientY: 540, pointerId: 1 });
    fireEvent.pointerUp(columnOf('2026-10-14'), { clientY: 540, pointerId: 1 });

    expect(onlivestart).not.toHaveBeenCalled();
  });
});
describe('scrolling this week into view', () => {
  const scroll = () => document.querySelector('[data-scroll]') as HTMLElement;

  beforeEach(() => {
    // Only the date is frozen, so the testing library's timers still run.
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 9, 14, 9, 40));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  function draw(over: Record<string, unknown> = {}) {
    return render(WeekCalendar, {
      props: {
        monday: '2026-10-12',
        timeblocks: [],
        onblock: vi.fn(),
        onslot: vi.fn(),
        ondraw: vi.fn(),
        onresize: vi.fn(),
        ...over,
      },
    });
  }

  it("puts this week's calendar at the last whole hour", async () => {
    draw({ thisWeek: true });

    await vi.waitFor(() => expect(scroll().scrollTop).toBe(540));
  });

  it('leaves another week at the scroll position it had', async () => {
    const { rerender } = draw({ thisWeek: false });
    scroll().scrollTop = 200;

    await rerender({ monday: '2026-10-19', thisWeek: false });

    expect(scroll().scrollTop).toBe(200);
  });

  it('scrolls back to the last whole hour when this week returns', async () => {
    const { rerender } = draw({ monday: '2026-10-19', thisWeek: false });
    scroll().scrollTop = 200;

    await rerender({ monday: '2026-10-12', thisWeek: true });

    await vi.waitFor(() => expect(scroll().scrollTop).toBe(540));
  });
});
