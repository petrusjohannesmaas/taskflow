import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/svelte';
import { mockIPC } from '@tauri-apps/api/mocks';
import Routines from './Routines.svelte';
import { time } from './index';
import type { RoutineDay, RoutineState } from './api';

const subFeature = time.subFeatures[1];
const TODAY = '2026-10-12'; // a Monday
const NAMES = ['Morning routine', 'Morning session', 'Lunch routine', 'Afternoon session', 'Evening'];

type Call = { cmd: string; args: Record<string, unknown> };

// A backend with one item in the Morning routine, whose state is kept per day.
// A weekend date has no windows, as the real one has none.
function backend(fail: Record<string, { kind: string; message: string }> = {}) {
  const calls: Call[] = [];
  const states: Record<string, RoutineState> = {};
  mockIPC((cmd, args) => {
    const a = (args ?? {}) as Record<string, unknown>;
    calls.push({ cmd, args: a });
    if (fail[cmd]) throw fail[cmd];
    if (cmd === 'routine_day') {
      const date = (a.date as string | null) ?? TODAY;
      const weekend = [0, 6].includes(new Date(`${date}T12:00:00Z`).getUTCDay());
      const day: RoutineDay = {
        date,
        today: TODAY,
        weekend,
        windows: weekend
          ? []
          : NAMES.map((name, i) => ({
              key: `window_${i}`,
              name,
              items: i === 0 ? [{ id: 1, title: 'Pray', state: states[date] ?? 'open' }] : [],
            })),
      };
      return day;
    }
    if (cmd === 'set_routine_state') states[a.date as string] = a.state as RoutineState;
    return undefined;
  });
  return calls;
}

const heading = () => screen.getByTestId('routine-date').textContent;
const tick = () => screen.getByRole('button', { name: 'Tick Pray' });
const cross = () => screen.getByRole('button', { name: 'Cross out Pray' });
const dayRequests = (calls: Call[]) => calls.filter((c) => c.cmd === 'routine_day').map((c) => c.args.date);

async function open(fail: Record<string, { kind: string; message: string }> = {}) {
  const calls = backend(fail);
  render(Routines, { subFeature });
  return calls;
}

describe('Routines', () => {
  it('opens on today, with the weekday, and shows the five windows in order', async () => {
    const calls = await open();

    await screen.findByRole('region', { name: 'Morning routine' });
    expect(dayRequests(calls)).toEqual([null]);
    expect(heading()).toBe('Monday 12 October 2026');
    expect(screen.getAllByRole('region').map((r) => r.getAttribute('aria-label') ?? r.querySelector('h3')?.textContent)).toEqual(NAMES);
  });

  it('shows an item open, then ticked after the Tick button, and reloads the day', async () => {
    const calls = await open();
    await screen.findByText('Pray');
    expect(tick().getAttribute('aria-pressed')).toBe('false');

    await fireEvent.click(tick());

    await waitFor(() => expect(tick().getAttribute('aria-pressed')).toBe('true'));
    expect(calls.filter((c) => c.cmd === 'set_routine_state')).toEqual([
      { cmd: 'set_routine_state', args: { itemId: 1, date: TODAY, state: 'ticked' } },
    ]);
    expect(dayRequests(calls)).toEqual([null, TODAY]);
  });

  it('crosses an item out, and sets it open again when its button is pressed a second time', async () => {
    await open();
    await screen.findByText('Pray');

    await fireEvent.click(cross());
    await waitFor(() => expect(cross().getAttribute('aria-pressed')).toBe('true'));
    await fireEvent.click(cross());

    await waitFor(() => expect(cross().getAttribute('aria-pressed')).toBe('false'));
    expect(tick().getAttribute('aria-pressed')).toBe('false');
  });

  it('moves a day at a time and back to today', async () => {
    const calls = await open();
    await screen.findByText('Pray');

    await fireEvent.click(screen.getByRole('button', { name: 'Next day' }));
    await waitFor(() => expect(heading()).toBe('Tuesday 13 October 2026'));
    await fireEvent.click(screen.getByRole('button', { name: 'Previous day' }));
    await waitFor(() => expect(heading()).toBe('Monday 12 October 2026'));
    await fireEvent.click(screen.getByRole('button', { name: 'Previous day' }));
    await waitFor(() => expect(heading()).toBe('Sunday 11 October 2026'));
    await fireEvent.click(screen.getByRole('button', { name: 'Today' }));

    await waitFor(() => expect(heading()).toBe('Monday 12 October 2026'));
    expect(dayRequests(calls)).toEqual([null, '2026-10-13', '2026-10-12', '2026-10-11', null]);
  });

  it('keeps a state on the day it was set, and shows other days as they are', async () => {
    await open();
    await screen.findByText('Pray');
    await fireEvent.click(tick());
    await waitFor(() => expect(tick().getAttribute('aria-pressed')).toBe('true'));

    await fireEvent.click(screen.getByRole('button', { name: 'Next day' }));
    await waitFor(() => expect(heading()).toBe('Tuesday 13 October 2026'));
    expect(tick().getAttribute('aria-pressed')).toBe('false');
    await fireEvent.click(cross());
    await waitFor(() => expect(cross().getAttribute('aria-pressed')).toBe('true'));

    await fireEvent.click(screen.getByRole('button', { name: 'Previous day' }));
    await waitFor(() => expect(heading()).toBe('Monday 12 October 2026'));
    expect(tick().getAttribute('aria-pressed')).toBe('true');
    expect(cross().getAttribute('aria-pressed')).toBe('false');
  });

  it('sets a state on a day before today', async () => {
    const calls = await open();
    await screen.findByText('Pray');
    // Monday 12th back through the weekend to Friday the 9th.
    for (let i = 0; i < 3; i++) await fireEvent.click(screen.getByRole('button', { name: 'Previous day' }));
    await waitFor(() => expect(heading()).toBe('Friday 9 October 2026'));

    await fireEvent.click(tick());

    await waitFor(() => expect(tick().getAttribute('aria-pressed')).toBe('true'));
    expect(calls.find((c) => c.cmd === 'set_routine_state')?.args).toEqual({ itemId: 1, date: '2026-10-09', state: 'ticked' });
  });

  it('shows the weekend message and no windows on a Saturday and a Sunday, and the switcher still works', async () => {
    await open();
    await screen.findByText('Pray');

    await fireEvent.click(screen.getByRole('button', { name: 'Previous day' }));
    await waitFor(() => expect(heading()).toBe('Sunday 11 October 2026'));
    expect(screen.getByText("It's weekend, enjoy your family time.")).toBeTruthy();
    expect(screen.queryAllByRole('region')).toEqual([]);

    await fireEvent.click(screen.getByRole('button', { name: 'Previous day' }));
    await waitFor(() => expect(heading()).toBe('Saturday 10 October 2026'));
    expect(screen.getByText("It's weekend, enjoy your family time.")).toBeTruthy();

    await fireEvent.click(screen.getByRole('button', { name: 'Today' }));
    await screen.findByText('Pray');
    expect(screen.queryByText("It's weekend, enjoy your family time.")).toBeNull();
  });

  it('shows the message and no windows when the day cannot be loaded', async () => {
    await open({ routine_day: { kind: 'storage', message: 'The database failed: disk full' } });

    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toBe('The database failed: disk full');
    expect(screen.queryAllByRole('region')).toEqual([]);
  });

  it('shows a refused change as it is, and keeps the state it had', async () => {
    await open({ set_routine_state: { kind: 'storage', message: 'The database failed: disk full' } });
    await screen.findByText('Pray');

    await fireEvent.click(tick());

    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toBe('The database failed: disk full');
    expect(tick().getAttribute('aria-pressed')).toBe('false');
  });

  it('keeps the day on screen when moving to another day fails', async () => {
    const calls = backend();
    render(Routines, { subFeature });
    await screen.findByText('Pray');
    // From here on the backend refuses every day.
    mockIPC((cmd) => {
      calls.push({ cmd, args: {} });
      throw { kind: 'storage', message: 'The database failed: disk full' };
    });

    await fireEvent.click(screen.getByRole('button', { name: 'Next day' }));

    expect((await screen.findByRole('alert')).textContent).toBe('The database failed: disk full');
    expect(heading()).toBe('Monday 12 October 2026');
    expect(within(screen.getByRole('region', { name: 'Morning routine' })).getByText('Pray')).toBeTruthy();
  });
});
