import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/svelte';
import { mockIPC } from '@tauri-apps/api/mocks';
import Routines from './Routines.svelte';
import { time } from './index';
import type { RoutineDay, RoutineItem, RoutineState } from './api';

const subFeature = time.subFeatures[1];
const TODAY = '2026-10-12'; // a Monday
const LINE = 'Checklist changes start today. Go to today to change them.';

type Call = { cmd: string; args: Record<string, unknown> };
type Failure = { kind: string; message: string };

const SLOTS = [
  { key: 'morning', name: 'Morning' },
  { key: 'afternoon', name: 'Afternoon' },
  { key: 'evening', name: 'Evening' },
];

const heading = () => screen.getByTestId('routine-date').textContent;
const dayRequests = (calls: Call[]) => calls.filter((c) => c.cmd === 'routine_day').map((c) => c.args.date);
const region = (name: string) => within(screen.getByRole('region', { name }));

function weekendOf(date: string) {
  return [0, 6].includes(new Date(`${date}T12:00:00Z`).getUTCDay());
}

// A backend with no blocks, whose weekend rule matches the real one.
function backend(fail: Record<string, Failure> = {}) {
  const calls: Call[] = [];
  mockIPC((cmd, args) => {
    const a = (args ?? {}) as Record<string, unknown>;
    calls.push({ cmd, args: a });
    if (fail[cmd]) throw fail[cmd];
    if (cmd === 'routine_day') {
      const date = (a.date as string | null) ?? TODAY;
      const weekend = weekendOf(date);
      const day: RoutineDay = {
        date,
        today: TODAY,
        weekend,
        slots: weekend ? [] : SLOTS.map((slot) => ({ ...slot, items: [] })),
      };
      return day;
    }
    return undefined;
  });
  return calls;
}

// A backend that keeps the blocks each change adds, edits or removes, and the
// state set on each day.
function storeBackend(seed: Partial<Record<string, RoutineItem[]>> = {}) {
  const calls: Call[] = [];
  const blocks = new Map<string, RoutineItem[]>(SLOTS.map((slot) => [slot.key, seed[slot.key] ?? []]));
  const states: Record<string, RoutineState> = {};
  let next = 1;
  mockIPC((cmd, args) => {
    const a = (args ?? {}) as Record<string, unknown>;
    calls.push({ cmd, args: a });
    if (cmd === 'routine_day') {
      const date = (a.date as string | null) ?? TODAY;
      const weekend = weekendOf(date);
      return {
        date,
        today: TODAY,
        weekend,
        slots: weekend
          ? []
          : SLOTS.map((slot) => ({
              ...slot,
              items: (blocks.get(slot.key) ?? []).map((item) => ({ ...item, state: states[date] ?? item.state })),
            })),
      } satisfies RoutineDay;
    }
    if (cmd === 'add_routine_item') {
      blocks.get(a.slot as string)!.push({
        id: next++,
        title: a.title as string,
        icon: a.icon as string,
        description: a.description as string,
        state: 'open',
      });
    }
    if (cmd === 'edit_routine_item') {
      for (const list of blocks.values()) {
        const found = list.find((item) => item.id === a.id);
        if (found) Object.assign(found, { title: a.title, icon: a.icon, description: a.description });
      }
    }
    if (cmd === 'remove_routine_item') {
      for (const [key, list] of blocks) blocks.set(key, list.filter((item) => item.id !== a.id));
    }
    if (cmd === 'set_routine_state') states[a.date as string] = a.state as RoutineState;
    return undefined;
  });
  return calls;
}

const addButton = (slot = 'Morning') => region(slot).getAllByRole('button', { name: 'Add block' })[0];
const titleField = () => screen.getByLabelText('Title') as HTMLInputElement;
const descriptionField = () => screen.getByLabelText('Description') as HTMLInputElement;

async function pickIcon(name: string) {
  await fireEvent.click(screen.getByRole('button', { name: 'Pick an icon' }));
  await fireEvent.input(screen.getByLabelText('Lucide icon name'), { target: { value: name } });
  await fireEvent.click(screen.getByRole('button', { name }));
  await fireEvent.click(screen.getByRole('button', { name: 'Use icon' }));
}

async function save() {
  await fireEvent.click(screen.getByRole('button', { name: 'Save' }));
}

describe('Routines', () => {
  it('shows Morning, Afternoon and Evening as three columns in order', async () => {
    backend();
    render(Routines, { subFeature });

    const regions = await screen.findAllByRole('region');
    expect(regions.map((r) => r.getAttribute('data-slot'))).toEqual(['morning', 'afternoon', 'evening']);
    expect(regions.map((r) => within(r).getByRole('heading', { level: 3 }).textContent?.trim())).toEqual([
      'Morning',
      'Afternoon',
      'Evening',
    ]);
    expect(regions.map((r) => r.querySelector('[data-icon]')?.getAttribute('data-icon'))).toEqual(['sunrise', 'sun', 'moon']);
  });

  it('adds a block with the slot, title, icon and description, and reloads the day', async () => {
    const calls = storeBackend();
    render(Routines, { subFeature });
    await screen.findAllByRole('region');

    await fireEvent.click(addButton());
    await fireEvent.input(titleField(), { target: { value: 'Stretch' } });
    await pickIcon('dumbbell');
    await fireEvent.input(descriptionField(), { target: { value: 'Ten minutes' } });
    await save();

    expect(await screen.findByText('Stretch')).toBeTruthy();
    expect(calls.find((c) => c.cmd === 'add_routine_item')?.args).toEqual({
      slot: 'morning',
      title: 'Stretch',
      icon: 'dumbbell',
      description: 'Ten minutes',
    });
    expect(dayRequests(calls)).toEqual([null, TODAY]);
  });

  it('starts a new block on the circle-check icon when no icon is picked', async () => {
    const calls = storeBackend();
    render(Routines, { subFeature });
    await screen.findAllByRole('region');

    await fireEvent.click(addButton('Evening'));
    await fireEvent.input(titleField(), { target: { value: 'Pray' } });
    await save();

    await waitFor(() =>
      expect(calls.find((c) => c.cmd === 'add_routine_item')?.args).toEqual({
        slot: 'evening',
        title: 'Pray',
        icon: 'circle-check',
        description: '',
      }),
    );
    expect(document.querySelector('[data-icon="circle-check"]')).toBeTruthy();
  });

  it('edits a block with its new title, icon and description', async () => {
    const calls = storeBackend({
      morning: [{ id: 1, title: 'Stretch', icon: 'dumbbell', description: '', state: 'open' }],
    });
    render(Routines, { subFeature });
    await screen.findByText('Stretch');

    await fireEvent.click(screen.getByRole('button', { name: 'Edit Stretch' }));
    await fireEvent.input(titleField(), { target: { value: 'Stretch well' } });
    await pickIcon('book-open');
    await fireEvent.input(descriptionField(), { target: { value: 'Ten minutes' } });
    await save();

    expect(await screen.findByText('Stretch well')).toBeTruthy();
    expect(calls.find((c) => c.cmd === 'edit_routine_item')?.args).toEqual({
      id: 1,
      title: 'Stretch well',
      icon: 'book-open',
      description: 'Ten minutes',
    });
  });

  it('refuses an empty title or a long description, and shows a backend refusal', async () => {
    const calls = storeBackend();
    render(Routines, { subFeature });
    await screen.findAllByRole('region');

    await fireEvent.click(addButton());
    await fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect((await screen.findByRole('alert')).textContent).toBe('Enter a title for the item.');
    expect(calls.some((c) => c.cmd === 'add_routine_item')).toBe(false);

    await fireEvent.input(titleField(), { target: { value: 'Stretch' } });
    await fireEvent.input(descriptionField(), { target: { value: 'x'.repeat(51) } });
    await fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(calls.some((c) => c.cmd === 'add_routine_item')).toBe(false);
    const kept = descriptionField().value.length === 50 || !!screen.queryByText('Keep the description to 50 characters or fewer.');
    expect(kept).toBe(true);
    expect(screen.getByRole('button', { name: 'Save' })).toBeTruthy();
  });
});

describe('Routines, a refused change', () => {
  it('shows the backend message in the dialog and keeps the typed block', async () => {
    const calls = backend({ add_routine_item: { kind: 'invalid', message: 'A slot holds at most three blocks.' } });
    render(Routines, { subFeature });
    await screen.findAllByRole('region');

    await fireEvent.click(addButton());
    await fireEvent.input(titleField(), { target: { value: 'Stretch' } });
    await fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    expect((await screen.findByRole('alert')).textContent).toBe('A slot holds at most three blocks.');
    expect(titleField().value).toBe('Stretch');
    expect(calls.filter((c) => c.cmd === 'routine_day').map((c) => c.args.date)).toEqual([null]);
  });
});

describe('Routines, past days and weekends', () => {
  it('hides the edit controls on a past day but keeps the states', async () => {
    const calls = storeBackend({ evening: [{ id: 1, title: 'Pray', icon: 'church', description: '', state: 'open' }] });
    render(Routines, { subFeature });
    await screen.findByText('Pray');

    // Monday the 12th back through the weekend to Friday the 9th.
    for (const shown of ['Sunday 11 October 2026', 'Saturday 10 October 2026', 'Friday 9 October 2026']) {
      await fireEvent.click(screen.getByRole('button', { name: 'Previous day' }));
      await waitFor(() => expect(heading()).toBe(shown));
    }

    expect(screen.getByText(LINE)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Edit Pray' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Remove Pray' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Add block' })).toBeNull();

    await fireEvent.click(screen.getByRole('button', { name: 'Tick Pray' }));
    await waitFor(() =>
      expect(calls.find((c) => c.cmd === 'set_routine_state')?.args).toEqual({
        itemId: 1,
        date: '2026-10-09',
        state: 'ticked',
      }),
    );
  });

  it('shows the weekend message and no grid', async () => {
    backend();
    render(Routines, { subFeature });
    await screen.findAllByRole('region');

    await fireEvent.click(screen.getByRole('button', { name: 'Previous day' }));
    await waitFor(() => expect(heading()).toBe('Sunday 11 October 2026'));

    expect(screen.getByText("It's weekend, enjoy your family time.")).toBeTruthy();
    expect(screen.queryAllByRole('region')).toEqual([]);
  });
});
