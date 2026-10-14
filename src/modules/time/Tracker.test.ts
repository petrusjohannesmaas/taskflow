import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/svelte';
import { mockIPC } from '@tauri-apps/api/mocks';
import Tracker from './Tracker.svelte';
import { time } from './index';
import type { TimerRun } from './api';

const subFeature = time.subFeatures[2];
const TODAY = '2026-10-14';

// The windows the screen asked the backend for, oldest first.
let asked: { from: string; to: string }[] = [];
// The updates the screen saved, oldest first.
let saved: { id: number; input: Record<string, unknown> }[] = [];
// The timer commands the screen sent, oldest first, and what it was sent.
let timerCalls: { command: string; args: unknown }[] = [];

// A backend that keeps clients, activities and the timeblocks of whatever week
// it is asked for, so a change shows up after the reload. It keeps one run,
// which is all the app has.
function backend(fail?: string, refuseUpdate = false, running: TimerRun | null = null) {
  let clients: { id: number; name: string; timeblocks: number }[] = [{ id: 1, name: 'Acme', timeblocks: 0 }];
  let activities: { id: number; name: string; timeblocks: number }[] = [{ id: 1, name: 'Design', timeblocks: 0 }];
  let timeblocks: (Record<string, unknown> & { date: string; start: string })[] = [];
  let timer = running;
  // The seconds the run has worked, and when it last started counting, so the
  // mock counts the way the backend does.
  let seconds = running?.seconds ?? 0;
  let since = 0;
  asked = [];
  saved = [];
  timerCalls = [];
  mockIPC((cmd, args) => {
    if (cmd === fail) throw { kind: 'storage', message: 'The database failed: disk I/O error' };
    if (cmd === 'timer_state') return { today: TODAY, timer };
    if (cmd === 'start_timer') {
      timerCalls.push({ command: cmd, args });
      const input = (args as { input: TimerRun }).input;
      since = Date.now();
      timer = { ...(timer ?? { date: TODAY, start: '09:00' }), description: input.description, client_id: input.client_id, activity_id: input.activity_id, paused: false, seconds };
      return timer;
    }
    if (cmd === 'pause_timer') {
      timerCalls.push({ command: cmd, args });
      seconds = Math.floor((Date.now() - since) / 1000);
      timer = { ...timer!, paused: true, seconds };
      return timer;
    }
    if (cmd === 'update_timer') {
      timerCalls.push({ command: cmd, args });
      const update = (args as { update: Partial<TimerRun> & { start?: string | null } }).update;
      timer = { ...timer!, ...update, seconds };
      return timer;
    }
    if (cmd === 'stop_timer') {
      timerCalls.push({ command: cmd, args });
      const savedBlock = { id: timeblocks.length + 1, client: 'Acme', activity: 'Design', date: TODAY, start: '09:00', end: '09:05', description: timer?.description ?? '' };
      timeblocks = [...timeblocks, savedBlock];
      timer = null;
      return [savedBlock];
    }
    if (cmd === 'list_clients') return clients;
    if (cmd === 'list_activities') return activities;
    if (cmd === 'list_timeblocks') {
      const { from, to } = args as { from: string; to: string };
      asked.push({ from, to });
      return timeblocks.filter((block) => block.date >= from && block.date <= to);
    }
    if (cmd === 'add_timeblock') {
      const input = (args as { input: { date: string; start: string; client_id: number; activity_id: number } }).input;
      const added = { id: timeblocks.length + 1, client: 'Acme', activity: 'Design', ...input };
      timeblocks = [...timeblocks, added];
      return added;
    }
    if (cmd === 'add_client') {
      clients = [...clients, { id: clients.length + 1, name: (args as { name: string }).name, timeblocks: 0 }];
      return clients[clients.length - 1];
    }
    if (cmd === 'add_activity') {
      activities = [...activities, { id: activities.length + 1, name: (args as { name: string }).name, timeblocks: 0 }];
      return activities[activities.length - 1];
    }
    if (cmd === 'delete_client') clients = clients.filter((c) => c.id !== (args as { id: number }).id);
    if (cmd === 'delete_activity') activities = activities.filter((a) => a.id !== (args as { id: number }).id);
    if (cmd === 'delete_timeblock') timeblocks = timeblocks.filter((b) => b.id !== (args as { id: number }).id);
    if (cmd === 'update_timeblock') {
      const { id, input } = args as { id: number; input: Record<string, unknown> };
      const before = timeblocks.find((b) => b.id === id);
      if (!before || refuseUpdate) throw { kind: 'invalid', message: 'That timeblock no longer exists.' };
      const after = { ...before, ...input };
      timeblocks = timeblocks.map((b) => (b.id === id ? after : b));
      saved.push({ id, input });
      return after;
    }
    return undefined;
  });
  return {
    // Puts a timeblock in the week on screen, the way the backend would.
    seed: (over: Record<string, unknown> = {}) => {
      timeblocks = [
        ...timeblocks,
        {
          id: timeblocks.length + 1,
          client_id: 1,
          client: 'Acme',
          activity_id: 1,
          activity: 'Design',
          date: TODAY,
          start: '09:00',
          end: '10:00',
          description: 'Kept',
          ...over,
        },
      ];
    },
  };
}


const openPicker = async (label: 'Client' | 'Activity') => {
  await fireEvent.click(screen.getByRole('button', { name: label }));
  await screen.findByRole('dialog', { name: label });
};

const column = (date: string) => screen.getByRole('group', { name: new RegExp(date) });

// A drag over the empty slots of a day, from one time to another.
const dragOnCalendar = (date: string, from: number, to: number) => {
  fireEvent.pointerDown(column(date), { clientY: from, pointerId: 1 });
  fireEvent.pointerMove(column(date), { clientY: to, pointerId: 1 });
  fireEvent.pointerUp(column(date), { clientY: to, pointerId: 1 });
};

// The same for one edge of a stored block.
const dragEdgeOnCalendar = (id: number, edge: string, from: number, to: number) => {
  fireEvent.pointerDown(document.querySelector(`[data-block="${id}"][data-edge="${edge}"]`)!, { clientY: from, pointerId: 1 });
  fireEvent.pointerMove(column(TODAY), { clientY: to, pointerId: 1 });
  fireEvent.pointerUp(column(TODAY), { clientY: to, pointerId: 1 });
};

// A run that was going before the screen opened.
const goingRun: TimerRun = {
  description: 'Wrote the brief',
  client_id: 1,
  activity_id: 1,
  date: TODAY,
  start: '08:30',
  paused: false,
  seconds: 1800,
};

// The counter, Start or Pause, and Stop.
const counter = () => screen.getByRole('timer').textContent?.trim();
const startPause = () => screen.getByRole('button', { name: /^(Start|Pause)$/ });

// Fills the three fields the timer needs, the way a person does.
async function fillFields() {
  await fireEvent.input(screen.getByLabelText('What are you working on?'), { target: { value: 'Wrote the brief' } });
  await openPicker('Client');
  await fireEvent.click(screen.getByRole('button', { name: 'Acme' }));
  await openPicker('Activity');
  await fireEvent.click(screen.getByRole('button', { name: 'Design' }));
}

describe('Tracker', () => {
  it('loads the clients and activities when it opens', async () => {
    backend();
    render(Tracker, { subFeature });
    await screen.findByRole('button', { name: 'This week · W42' });

    await openPicker('Client');

    expect(screen.getByRole('button', { name: 'Acme' })).toBeTruthy();
  });

  it('shows a new client at once, after the reload', async () => {
    backend();
    render(Tracker, { subFeature });
    await screen.findByRole('button', { name: 'This week · W42' });
    await openPicker('Client');

    await fireEvent.input(screen.getByLabelText('New client'), { target: { value: 'Gamma' } });
    await fireEvent.click(screen.getByRole('button', { name: 'Add client' }));

    expect(await screen.findByRole('button', { name: 'Gamma' })).toBeTruthy();
    await waitFor(() => expect(screen.getByRole('button', { name: 'Client' }).textContent?.trim()).toBe('Gamma'));
  });

  it('drops a deleted client from the list', async () => {
    backend();
    render(Tracker, { subFeature });
    await screen.findByRole('button', { name: 'This week · W42' });
    await openPicker('Client');

    await fireEvent.click(screen.getByRole('button', { name: 'Delete client Acme' }));
    await fireEvent.click(screen.getByRole('alertdialog').querySelectorAll('button')[1] ?? screen.getByText('Delete'));

    await screen.findByText('No clients yet.');
    expect(screen.queryByRole('button', { name: 'Acme' })).toBeNull();
  });

  it('records a timeblock by clicking an empty slot and saving the modal', async () => {
    backend();
    render(Tracker, { subFeature });
    await screen.findByRole('button', { name: 'This week · W42' });
    await openPicker('Client');
    await fireEvent.click(screen.getByRole('button', { name: 'Acme' }));
    await openPicker('Activity');
    await fireEvent.click(screen.getByRole('button', { name: 'Design' }));

    fireEvent.click(screen.getByRole('group', { name: /2026-10-14/ }), { clientY: 540 });

    await screen.findByRole('dialog', { name: 'New timeblock' });
    await fireEvent.input(screen.getByLabelText('Description'), { target: { value: 'Kick-off' } });
    await fireEvent.click(screen.getByRole('button', { name: 'Update' }));

    expect(await screen.findByRole('button', { name: 'Design for Acme, 09:00 to 09:30' })).toBeTruthy();
  });

  it('opens a stored timeblock for editing and saves the change', async () => {
    const fake = backend();
    fake.seed();
    render(Tracker, { subFeature });
    await screen.findByRole('button', { name: 'This week · W42' });

    await fireEvent.click(await screen.findByRole('button', { name: 'Design for Acme, 09:00 to 10:00' }));

    await screen.findByRole('dialog', { name: 'Timeblock' });
    await fireEvent.input(screen.getByLabelText('End'), { target: { value: '11:15' } });
    await fireEvent.click(screen.getByRole('button', { name: 'Update' }));

    expect(await screen.findByRole('button', { name: 'Design for Acme, 09:00 to 11:15' })).toBeTruthy();
  });

  it('opens the modal on the times a click made on the calendar', async () => {
    backend();
    render(Tracker, { subFeature });
    await screen.findByRole('button', { name: 'This week · W42' });

    fireEvent.click(screen.getByRole('group', { name: /2026-10-14/ }), { clientY: 1439 });

    await screen.findByRole('dialog', { name: 'New timeblock' });
    expect((screen.getByLabelText('Date') as HTMLInputElement).value).toBe('2026-10-14');
    expect((screen.getByLabelText('Start') as HTMLInputElement).value).toBe('23:55');
    expect((screen.getByLabelText('End') as HTMLInputElement).value).toBe('23:59');
  });

  it('saves a drawn block once the modal saves it', async () => {
    backend();
    render(Tracker, { subFeature });
    await screen.findByRole('button', { name: 'This week · W42' });
    await openPicker('Client');
    await fireEvent.click(screen.getByRole('button', { name: 'Acme' }));
    await openPicker('Activity');
    await fireEvent.click(screen.getByRole('button', { name: 'Design' }));

    dragOnCalendar(TODAY, 540, 600);

    await screen.findByRole('dialog', { name: 'New timeblock' });
    expect((screen.getByLabelText('Start') as HTMLInputElement).value).toBe('09:00');
    expect((screen.getByLabelText('End') as HTMLInputElement).value).toBe('10:00');

    await fireEvent.input(screen.getByLabelText('Description'), { target: { value: 'Dragged' } });
    await fireEvent.click(screen.getByRole('button', { name: 'Update' }));

    expect(await screen.findByRole('button', { name: 'Design for Acme, 09:00 to 10:00' })).toBeTruthy();
  });

  it('saves a dragged edge once, when the pointer is let go', async () => {
    const fake = backend();
    fake.seed();
    render(Tracker, { subFeature });
    await screen.findByRole('button', { name: 'Design for Acme, 09:00 to 10:00' });

    dragEdgeOnCalendar(1, 'bottom', 600, 660);

    await waitFor(() => expect(screen.getByRole('button', { name: 'Design for Acme, 09:00 to 11:00' })).toBeTruthy());
    expect(saved).toEqual([
      { id: 1, input: { client_id: 1, activity_id: 1, date: TODAY, start: '09:00', end: '11:00', description: 'Kept' } },
    ]);
  });

  it('puts a block back on its stored times when the backend refuses a resize', async () => {
    const fake = backend(undefined, true);
    fake.seed();
    render(Tracker, { subFeature });
    await screen.findByRole('button', { name: 'Design for Acme, 09:00 to 10:00' });

    dragEdgeOnCalendar(1, 'bottom', 600, 660);

    expect((await screen.findByRole('alert')).textContent).toContain('no longer exists');
    expect(screen.getByRole('button', { name: 'Design for Acme, 09:00 to 10:00' })).toBeTruthy();
    expect(saved).toHaveLength(0);
  });

  it('refuses to start without a description, a client and an activity, and names them', async () => {
    backend();
    render(Tracker, { subFeature });
    await screen.findByRole('button', { name: 'This week · W42' });

    await fireEvent.click(startPause());

    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain('description');
    expect(alert.textContent).toContain('client');
    expect(alert.textContent).toContain('activity');
    expect(timerCalls).toHaveLength(0);
    expect(counter()).toBe('00:00:00');
  });

  it('counts the run up while it goes, and stops on Pause', async () => {
    vi.useFakeTimers();
    try {
      backend();
      render(Tracker, { subFeature });
      await screen.findByRole('button', { name: 'This week · W42' });
      await fillFields();

      await fireEvent.click(startPause());
      expect(timerCalls.map((call) => call.command)).toEqual(['start_timer']);
      await vi.advanceTimersByTimeAsync(3000);
      expect(counter()).toBe('00:00:03');

      await fireEvent.click(startPause());
      expect(timerCalls.map((call) => call.command)).toEqual(['start_timer', 'pause_timer']);
      // The counter freezes on what the backend says it ran.
      await waitFor(() => expect(counter()).toBe('00:00:03'));
      expect(startPause().textContent?.trim()).toBe('Start');
      await vi.advanceTimersByTimeAsync(5000);
      expect(counter()).toBe('00:00:03');
    } finally {
      vi.useRealTimers();
    }
  });

  it('counts on again after a pause', async () => {
    vi.useFakeTimers();
    try {
      backend();
      render(Tracker, { subFeature });
      await screen.findByRole('button', { name: 'This week · W42' });
      await fillFields();

      await fireEvent.click(startPause());
      await vi.advanceTimersByTimeAsync(2000);
      await fireEvent.click(startPause());
      await waitFor(() => expect(startPause().textContent?.trim()).toBe('Start'));
      await vi.advanceTimersByTimeAsync(5000);
      expect(counter()).toBe('00:00:02');

      await fireEvent.click(startPause());
      await vi.advanceTimersByTimeAsync(2000);
      expect(counter()).toBe('00:00:04');
      expect(startPause().textContent?.trim()).toBe('Pause');
    } finally {
      vi.useRealTimers();
    }
  });

  it('saves the run as a timeblock on Stop, and keeps the top bar', async () => {
    backend();
    render(Tracker, { subFeature });
    await screen.findByRole('button', { name: 'This week · W42' });
    await fillFields();
    await fireEvent.click(startPause());

    await fireEvent.click(screen.getByRole('button', { name: 'Stop' }));

    expect(await screen.findByRole('button', { name: 'Design for Acme, 09:00 to 09:05' })).toBeTruthy();
    expect(counter()).toBe('00:00:00');
    expect((screen.getByLabelText('What are you working on?') as HTMLInputElement).value).toBe('Wrote the brief');
    expect(screen.getByRole('button', { name: 'Client' }).textContent?.trim()).toBe('Acme');
    expect(timerCalls.map((call) => call.command)).toEqual(['start_timer', 'stop_timer']);
  });

  it('shows a run that was already going, with its fields', async () => {
    backend(undefined, false, goingRun);
    render(Tracker, { subFeature });

    await screen.findByRole('button', { name: 'This week · W42' });

    expect(counter()).toBe('00:30:00');
    expect((screen.getByLabelText('What are you working on?') as HTMLInputElement).value).toBe('Wrote the brief');
    await waitFor(() => expect(screen.getByRole('button', { name: 'Client' }).textContent?.trim()).toBe('Acme'));
    expect(screen.getByRole('button', { name: 'Activity' }).textContent?.trim()).toBe('Design');
    expect(screen.getByTestId('live')).toBeTruthy();
  });

  it('saves a changed field to the run that is holding it', async () => {
    backend(undefined, false, goingRun);
    render(Tracker, { subFeature });
    await screen.findByRole('button', { name: 'This week · W42' });

    const description = screen.getByLabelText('What are you working on?');
    await fireEvent.input(description, { target: { value: 'Wrote the copy' } });
    // Nothing is sent while the description is only being typed.
    expect(timerCalls).toHaveLength(0);

    await fireEvent.change(description);
    await openPicker('Client');
    await fireEvent.click(screen.getByRole('button', { name: 'Acme' }));

    expect(timerCalls.map((call) => call.command)).toEqual(['update_timer', 'update_timer']);
    expect(timerCalls[0].args).toEqual({ update: { description: 'Wrote the copy', client_id: 1, activity_id: 1 } });
  });

  it('shows the refusal when the backend will not start a run', async () => {
    mockIPC((cmd) => {
      if (cmd === 'timer_state') return { today: TODAY, timer: null };
      if (cmd === 'list_clients') return [{ id: 1, name: 'Acme', timeblocks: 0 }];
      if (cmd === 'list_activities') return [{ id: 1, name: 'Design', timeblocks: 0 }];
      if (cmd === 'list_timeblocks') return [];
      throw { kind: 'invalid', message: 'The timer is already running.' };
    });
    render(Tracker, { subFeature });
    await screen.findByRole('button', { name: 'This week · W42' });
    await fillFields();

    await fireEvent.click(startPause());

    expect((await screen.findByRole('alert')).textContent).toContain('already running');
  });

  it('keeps nothing behind after Stop when the backend refuses it', async () => {
    mockIPC((cmd) => {
      if (cmd === 'timer_state') return { today: TODAY, timer: goingRun };
      if (cmd === 'list_clients') return [{ id: 1, name: 'Acme', timeblocks: 0 }];
      if (cmd === 'list_activities') return [{ id: 1, name: 'Design', timeblocks: 0 }];
      if (cmd === 'list_timeblocks') return [];
      throw { kind: 'invalid', message: 'There is no timer to stop.' };
    });
    render(Tracker, { subFeature });
    await screen.findByRole('button', { name: 'This week · W42' });

    await fireEvent.click(screen.getByRole('button', { name: 'Stop' }));

    expect((await screen.findByRole('alert')).textContent).toContain('no timer to stop');
    expect(counter()).toBe('00:30:00');
  });

  it('leaves nothing behind when a draft is cancelled', async () => {
    backend();
    render(Tracker, { subFeature });
    await screen.findByRole('button', { name: 'This week · W42' });

    fireEvent.click(screen.getByRole('group', { name: /2026-10-14/ }), { clientY: 540 });
    await screen.findByRole('dialog', { name: 'New timeblock' });
    await fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));

    await waitFor(() => expect(screen.queryByTestId('draft')).toBeNull());
    expect(screen.queryByRole('button', { name: 'Design for Acme, 09:00 to 09:30' })).toBeNull();
  });

  it('opens on the week that holds today', async () => {
    backend();
    render(Tracker, { subFeature });

    expect(await screen.findByRole('button', { name: 'This week · W42' })).toBeTruthy();
    expect(screen.getByRole('group', { name: /2026-10-14/ })).toBeTruthy();
  });

  it('asks for the week after each arrow press, and the current one from the label', async () => {
    backend();
    render(Tracker, { subFeature });
    await screen.findByRole('button', { name: 'This week · W42' });
    asked = [];

    await fireEvent.click(screen.getByRole('button', { name: 'Next week' }));
    await waitFor(() => expect(screen.getByRole('button', { name: '19 to 25 October · W43' })).toBeTruthy());
    expect(asked.map((w) => w.from)).toEqual(['2026-10-19']);

    await fireEvent.click(screen.getByRole('button', { name: 'Previous week' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'This week · W42' })).toBeTruthy());
    expect(asked.map((w) => w.from)).toEqual(['2026-10-19', '2026-10-12']);

    await fireEvent.click(screen.getByRole('button', { name: 'Next week' }));
    await waitFor(() => expect(screen.getByRole('button', { name: '19 to 25 October · W43' })).toBeTruthy());
    await fireEvent.click(screen.getByRole('button', { name: '19 to 25 October · W43' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'This week · W42' })).toBeTruthy());
    expect(asked.map((w) => w.from)).toEqual(['2026-10-19', '2026-10-12', '2026-10-19', '2026-10-12']);
  });

  it('switches between the calendar and the list, keeping the week', async () => {
    backend();
    render(Tracker, { subFeature });
    await screen.findByRole('button', { name: 'This week · W42' });

    await fireEvent.click(screen.getByRole('button', { name: 'List view' }));

    expect(screen.getByText('No timeblocks this week.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'This week · W42' })).toBeTruthy();

    await fireEvent.click(screen.getByRole('button', { name: 'Calendar view' }));

    expect(screen.queryByText('No timeblocks this week.')).toBeNull();
    expect(screen.getByRole('button', { name: 'This week · W42' })).toBeTruthy();
  });

  it('shows the error when the week cannot be loaded', async () => {
    backend('list_timeblocks');
    render(Tracker, { subFeature });

    expect((await screen.findByRole('alert')).textContent).toContain('The database failed');
  });

  it('keeps what the top bar is working on for the next timeblock', async () => {
    backend();
    render(Tracker, { subFeature });
    await screen.findByRole('button', { name: 'This week · W42' });

    await fireEvent.input(screen.getByLabelText('What are you working on?'), { target: { value: 'Wrote the brief' } });
    await openPicker('Client');
    await fireEvent.click(screen.getByRole('button', { name: 'Acme' }));

    // The picker closed on choosing, and the choice is still on the button.
    expect(screen.getByRole('button', { name: 'Client' }).textContent?.trim()).toBe('Acme');
    expect((screen.getByLabelText('What are you working on?') as HTMLInputElement).value).toBe('Wrote the brief');
  });

  it('stops a paused run, because Stop works on a run that is not counting', async () => {
    backend();
    render(Tracker, { subFeature });
    await screen.findByRole('button', { name: 'This week · W42' });
    await fillFields();
    await fireEvent.click(startPause());
    await waitFor(() => expect(startPause().textContent?.trim()).toBe('Pause'));
    await fireEvent.click(startPause());
    await waitFor(() => expect(startPause().textContent?.trim()).toBe('Start'));
    // jsdom still delivers a click to a disabled button, so the state is checked too.
    expect((screen.getByRole('button', { name: 'Stop' }) as HTMLButtonElement).disabled).toBe(false);

    await fireEvent.click(screen.getByRole('button', { name: 'Stop' }));

    expect(await screen.findByRole('button', { name: 'Design for Acme, 09:00 to 09:05' })).toBeTruthy();
    expect(counter()).toBe('00:00:00');
    expect(timerCalls.map((call) => call.command)).toEqual(['start_timer', 'pause_timer', 'stop_timer']);
  });

  it('keeps a description typed in the modal for a new block away from the run and the top bar', async () => {
    backend(undefined, false, goingRun);
    render(Tracker, { subFeature });
    await screen.findByRole('button', { name: 'This week · W42' });

    fireEvent.click(column('2026-10-12'), { clientY: 60 });
    await screen.findByRole('dialog', { name: 'New timeblock' });
    // A new block starts from the top bar's description.
    const field = screen.getByLabelText('Description') as HTMLInputElement;
    expect(field.value).toBe('Wrote the brief');
    await fireEvent.input(field, { target: { value: 'Testing the modal' } });
    await fireEvent.change(field);
    await fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));

    expect(timerCalls).toHaveLength(0);
    expect((screen.getByLabelText('What are you working on?') as HTMLInputElement).value).toBe('Wrote the brief');
  });

  it('keeps a description edited on a stored block away from the run and the top bar', async () => {
    const fake = backend(undefined, false, goingRun);
    fake.seed();
    render(Tracker, { subFeature });
    await screen.findByRole('button', { name: 'This week · W42' });

    await fireEvent.click(await screen.findByRole('button', { name: 'Design for Acme, 09:00 to 10:00' }));
    await screen.findByRole('dialog', { name: 'Timeblock' });
    const field = screen.getByLabelText('Description') as HTMLInputElement;
    await fireEvent.input(field, { target: { value: 'Edited later' } });
    await fireEvent.change(field);
    await fireEvent.click(screen.getByRole('button', { name: 'Update' }));

    await waitFor(() => expect(saved).toHaveLength(1));
    expect(saved[0].input.description).toBe('Edited later');
    expect(timerCalls).toHaveLength(0);
    expect((screen.getByLabelText('What are you working on?') as HTMLInputElement).value).toBe('Wrote the brief');
  });

  it('leaves the top bar empty when a block is edited with no run going', async () => {
    const fake = backend();
    fake.seed();
    render(Tracker, { subFeature });
    await screen.findByRole('button', { name: 'This week · W42' });

    await fireEvent.click(await screen.findByRole('button', { name: 'Design for Acme, 09:00 to 10:00' }));
    await screen.findByRole('dialog', { name: 'Timeblock' });
    await fireEvent.input(screen.getByLabelText('Description'), { target: { value: 'Edited later' } });
    await fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));

    expect((screen.getByLabelText('What are you working on?') as HTMLInputElement).value).toBe('');
  });
});
