import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/svelte';
import { mockIPC } from '@tauri-apps/api/mocks';
import Tracker from './Tracker.svelte';
import { tasks } from './index';

const subFeature = tasks.subFeatures[1];

// A backend that keeps clients and activities, so adding shows up after the reload.
function backend() {
  let clients: { id: number; name: string; timeblocks: number }[] = [{ id: 1, name: 'Acme', timeblocks: 0 }];
  const activities = [{ id: 1, name: 'Design', timeblocks: 0 }];
  let timeblocks: Record<string, unknown>[] = [];
  mockIPC((cmd, args) => {
    if (cmd === 'list_clients') return clients;
    if (cmd === 'list_activities') return activities;
    if (cmd === 'list_timeblocks') return timeblocks;
    if (cmd === 'add_timeblock') {
      const input = (args as { input: { client_id: number; activity_id: number } }).input;
      timeblocks = [{ id: 1, client: 'Acme', activity: 'Design', ...input }, ...timeblocks];
      return timeblocks[0];
    }
    if (cmd === 'add_client') {
      clients = [...clients, { id: 2, name: (args as { name: string }).name, timeblocks: 0 }];
      return clients[1];
    }
    if (cmd === 'delete_client') clients = clients.filter((c) => c.id !== (args as { id: number }).id);
    return undefined;
  });
}

// A name shows in the dropdowns as well as in the panel, so the checks look in the panel.
const panel = (name: 'Clients' | 'Activities') => within(screen.getByRole('region', { name }));

describe('Tracker', () => {
  it('loads the clients and activities when it opens', async () => {
    backend();
    render(Tracker, { subFeature });

    expect(await within(await screen.findByRole('region', { name: 'Clients' })).findByText('Acme')).toBeTruthy();
    expect(panel('Activities').getByText('Design')).toBeTruthy();
  });

  it('shows a new client at once, after the reload', async () => {
    backend();
    render(Tracker, { subFeature });
    await panel('Clients').findByText('Acme');

    await fireEvent.input(screen.getByLabelText('New client'), { target: { value: 'Gamma' } });
    await fireEvent.click(screen.getByRole('button', { name: 'Add client' }));

    expect(await panel('Clients').findByText('Gamma')).toBeTruthy();
  });

  it('drops a deleted client from the list', async () => {
    backend();
    render(Tracker, { subFeature });
    await panel('Clients').findByText('Acme');

    await fireEvent.click(screen.getByRole('button', { name: 'Delete client Acme' }));
    await fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Delete' }));

    await screen.findByText('No clients yet.');
    expect(panel('Clients').queryByText('Acme')).toBeNull();
  });

  it('records a timeblock through the form and lists it', async () => {
    backend();
    render(Tracker, { subFeature });
    await panel('Clients').findByText('Acme');
    expect(await screen.findByText('No timeblocks yet.')).toBeTruthy();

    await fireEvent.change(screen.getByLabelText('Activity'), { target: { value: '1' } });
    await fireEvent.change(screen.getByLabelText('Client'), { target: { value: '1' } });
    await fireEvent.input(screen.getByLabelText('Start'), { target: { value: '09:00' } });
    await fireEvent.input(screen.getByLabelText('End'), { target: { value: '10:30' } });
    await fireEvent.input(screen.getByLabelText('Description'), { target: { value: 'Kick-off' } });
    await fireEvent.click(screen.getByRole('button', { name: 'Add timeblock' }));

    expect(await screen.findByText('Kick-off')).toBeTruthy();
    expect(screen.getByText('1 h 30 min')).toBeTruthy();
    expect(screen.queryByText('No timeblocks yet.')).toBeNull();
  });

  it('shows the error when the lists cannot be loaded', async () => {
    mockIPC(() => {
      throw { kind: 'storage', message: 'The database failed: disk I/O error' };
    });
    render(Tracker, { subFeature });

    expect((await screen.findByRole('alert')).textContent).toContain('The database failed');
  });
});
