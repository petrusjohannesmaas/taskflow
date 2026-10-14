import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/svelte';
import { mockIPC } from '@tauri-apps/api/mocks';
import Tracker from './Tracker.svelte';
import { time } from './index';

const subFeature = time.subFeatures[2];
const TODAY = '2026-10-14';

// The windows the screen asked the backend for, oldest first.
let asked: { from: string; to: string }[] = [];

// A backend that keeps clients, activities and the timeblocks of whatever week
// it is asked for, so a change shows up after the reload.
function backend(fail?: string) {
  let clients: { id: number; name: string; timeblocks: number }[] = [{ id: 1, name: 'Acme', timeblocks: 0 }];
  let activities: { id: number; name: string; timeblocks: number }[] = [{ id: 1, name: 'Design', timeblocks: 0 }];
  let timeblocks: (Record<string, unknown> & { date: string; start: string })[] = [];
  asked = [];
  mockIPC((cmd, args) => {
    if (cmd === fail) throw { kind: 'storage', message: 'The database failed: disk I/O error' };
    if (cmd === 'timer_state') return { today: TODAY, timer: null };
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
    return undefined;
  });
}

const openPicker = async (label: 'Client' | 'Activity') => {
  await fireEvent.click(screen.getByRole('button', { name: label }));
  await screen.findByRole('dialog', { name: label });
};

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

  it('records a timeblock through the form and shows it on the calendar', async () => {
    backend();
    render(Tracker, { subFeature });
    await screen.findByRole('button', { name: 'This week · W42' });

    // The picker's buttons share their names with the form's selects, so the
    // selects are asked for by their role. The form appears once the lists land.
    await screen.findByRole('combobox', { name: 'Activity' });
    await fireEvent.change(screen.getByRole('combobox', { name: 'Activity' }), { target: { value: '1' } });
    await fireEvent.change(screen.getByRole('combobox', { name: 'Client' }), { target: { value: '1' } });
    await fireEvent.input(screen.getByLabelText('Start'), { target: { value: '09:00' } });
    await fireEvent.input(screen.getByLabelText('End'), { target: { value: '10:30' } });
    await fireEvent.input(screen.getByLabelText('Description'), { target: { value: 'Kick-off' } });
    await fireEvent.click(screen.getByRole('button', { name: 'Add timeblock' }));

    expect(await screen.findByRole('button', { name: 'Design for Acme, 09:00 to 10:30' })).toBeTruthy();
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
});