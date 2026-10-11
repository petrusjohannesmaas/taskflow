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
    for (const shown of ['Sunday 11 October 2026', 'Saturday 10 October 2026', 'Friday 9 October 2026']) {
      await fireEvent.click(screen.getByRole('button', { name: 'Previous day' }));
      await waitFor(() => expect(heading()).toBe(shown));
    }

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
    backend();
    render(Routines, { subFeature });
    await screen.findByText('Pray');
    // From here on the backend refuses every day.
    mockIPC(() => {
      throw { kind: 'storage', message: 'The database failed: disk full' };
    });

    await fireEvent.click(screen.getByRole('button', { name: 'Next day' }));

    expect((await screen.findByRole('alert')).textContent).toBe('The database failed: disk full');
    expect(heading()).toBe('Monday 12 October 2026');
    expect(within(screen.getByRole('region', { name: 'Morning routine' })).getByText('Pray')).toBeTruthy();
  });
});

// A backend whose Morning routine items can be added, renamed and removed.
function editBackend(today = TODAY) {
  const calls: Call[] = [];
  let next = 2;
  let items = [{ id: 1, title: 'Pray', state: 'open' as RoutineState }];
  mockIPC((cmd, args) => {
    const a = (args ?? {}) as Record<string, unknown>;
    calls.push({ cmd, args: a });
    if (cmd === 'routine_day') {
      const date = (a.date as string | null) ?? today;
      return {
        date,
        today,
        weekend: false,
        windows: NAMES.map((name, i) => ({ key: `window_${i}`, name, items: i === 0 ? items : [] })),
      } satisfies RoutineDay;
    }
    if (cmd === 'add_routine_item') items = [...items, { id: next++, title: (a.title as string).trim(), state: 'open' }];
    if (cmd === 'rename_routine_item') items = items.map((i) => (i.id === a.id ? { ...i, title: a.title as string } : i));
    if (cmd === 'remove_routine_item') items = items.filter((i) => i.id !== a.id);
    return undefined;
  });
  return calls;
}

const newItemField = () => screen.getByLabelText('New item in Morning routine') as HTMLInputElement;
const LINE = 'Checklist changes start today. Go to today to change them.';

describe('Routines, editing the checklist', () => {
  it('adds an item to its window, then shows the reloaded day', async () => {
    const calls = editBackend();
    render(Routines, { subFeature });
    await screen.findByText('Pray');

    await fireEvent.input(newItemField(), { target: { value: 'Wake up' } });
    await fireEvent.click(screen.getByRole('button', { name: 'Add to Morning routine' }));

    expect(await screen.findByText('Wake up')).toBeTruthy();
    expect(calls.find((c) => c.cmd === 'add_routine_item')?.args).toEqual({ slot: 'window_0', title: 'Wake up' });
    expect(dayRequests(calls)).toEqual([null, TODAY]);
    expect(newItemField().value).toBe('');
  });

  it('renames an item and shows the new title after the reload', async () => {
    const calls = editBackend();
    render(Routines, { subFeature });
    await screen.findByText('Pray');

    await fireEvent.click(screen.getByRole('button', { name: 'Rename Pray' }));
    await fireEvent.input(screen.getByLabelText('Rename Pray'), { target: { value: 'Pray and read' } });
    await fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    expect(await screen.findByText('Pray and read')).toBeTruthy();
    expect(calls.find((c) => c.cmd === 'rename_routine_item')?.args).toEqual({ id: 1, title: 'Pray and read' });
  });

  it('removes an item after the confirmation', async () => {
    const calls = editBackend();
    render(Routines, { subFeature });
    await screen.findByText('Pray');

    await fireEvent.click(screen.getByRole('button', { name: 'Remove Pray' }));
    await fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Remove' }));

    await waitFor(() => expect(screen.queryByText('Pray')).toBeNull());
    expect(calls.find((c) => c.cmd === 'remove_routine_item')?.args).toEqual({ id: 1 });
  });

  it('keeps the typed text and shows the message when the backend refuses a title', async () => {
    backend({ add_routine_item: { kind: 'invalid', message: 'Enter a title for the item.' } });
    render(Routines, { subFeature });
    await screen.findByText('Pray');

    await fireEvent.input(newItemField(), { target: { value: '   ' } });
    await fireEvent.click(screen.getByRole('button', { name: 'Add to Morning routine' }));

    expect((await screen.findByRole('alert')).textContent).toBe('Enter a title for the item.');
    expect(newItemField().value).toBe('   ');
  });

  it('allows edits today, and shows no line about them', async () => {
    editBackend();
    render(Routines, { subFeature });
    await screen.findByText('Pray');

    expect(newItemField().disabled).toBe(false);
    expect(screen.queryByText(LINE)).toBeNull();
  });

  it('disables the edit controls on a past day, says why, and still lets a state change', async () => {
    const calls = editBackend();
    render(Routines, { subFeature });
    await screen.findByText('Pray');

    await fireEvent.click(screen.getByRole('button', { name: 'Previous day' }));
    await waitFor(() => expect(heading()).toBe('Sunday 11 October 2026'));

    expect(screen.getByText(LINE)).toBeTruthy();
    expect(newItemField().disabled).toBe(true);
    expect((screen.getByRole('button', { name: 'Rename Pray' }) as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByRole('button', { name: 'Remove Pray' }) as HTMLButtonElement).disabled).toBe(true);
    await fireEvent.click(tick());
    await waitFor(() => expect(calls.some((c) => c.cmd === 'set_routine_state')).toBe(true));
  });

  it('allows edits on a future day, and the day shown reloads with the change', async () => {
    const calls = editBackend();
    render(Routines, { subFeature });
    await screen.findByText('Pray');
    await fireEvent.click(screen.getByRole('button', { name: 'Next day' }));
    await waitFor(() => expect(heading()).toBe('Tuesday 13 October 2026'));

    expect(screen.queryByText(LINE)).toBeNull();
    expect(newItemField().disabled).toBe(false);
    await fireEvent.input(newItemField(), { target: { value: 'Wake up' } });
    await fireEvent.click(screen.getByRole('button', { name: 'Add to Morning routine' }));

    expect(await screen.findByText('Wake up')).toBeTruthy();
    expect(dayRequests(calls).at(-1)).toBe('2026-10-13');
    expect(heading()).toBe('Tuesday 13 October 2026');
  });

  it('says nothing about the checklist on a past weekend, which has none', async () => {
    backend();
    render(Routines, { subFeature });
    await screen.findByText('Pray');

    await fireEvent.click(screen.getByRole('button', { name: 'Previous day' }));
    await waitFor(() => expect(heading()).toBe('Sunday 11 October 2026'));

    expect(screen.getByText("It's weekend, enjoy your family time.")).toBeTruthy();
    expect(screen.queryByText(LINE)).toBeNull();
  });

  it('closes an open rename when the owner moves to a past day', async () => {
    editBackend();
    render(Routines, { subFeature });
    await screen.findByText('Pray');
    await fireEvent.click(screen.getByRole('button', { name: 'Rename Pray' }));
    expect(screen.getByRole('textbox', { name: 'Rename Pray' })).toBeTruthy();

    await fireEvent.click(screen.getByRole('button', { name: 'Previous day' }));
    await waitFor(() => expect(heading()).toBe('Sunday 11 October 2026'));

    expect(screen.queryByRole('textbox', { name: 'Rename Pray' })).toBeNull();
    expect((screen.getByRole('button', { name: 'Rename Pray' }) as HTMLButtonElement).disabled).toBe(true);
  });
});
