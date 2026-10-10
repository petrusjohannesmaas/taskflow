import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/svelte';
import { mockIPC } from '@tauri-apps/api/mocks';
import Tracker from './Tracker.svelte';
import { tasks } from './index';

const subFeature = tasks.subFeatures[1];

// A backend that keeps clients and activities, so adding shows up after the reload.
function backend() {
  let clients: { id: number; name: string; timeblocks: number }[] = [{ id: 1, name: 'Acme', timeblocks: 0 }];
  const activities = [{ id: 1, name: 'Design', timeblocks: 0 }];
  mockIPC((cmd, args) => {
    if (cmd === 'list_clients') return clients;
    if (cmd === 'list_activities') return activities;
    if (cmd === 'add_client') {
      clients = [...clients, { id: 2, name: (args as { name: string }).name, timeblocks: 0 }];
      return clients[1];
    }
    if (cmd === 'delete_client') clients = clients.filter((c) => c.id !== (args as { id: number }).id);
    return undefined;
  });
}

describe('Tracker', () => {
  it('loads the clients and activities when it opens', async () => {
    backend();
    render(Tracker, { subFeature });

    expect(await screen.findByText('Acme')).toBeTruthy();
    expect(screen.getByText('Design')).toBeTruthy();
  });

  it('shows a new client at once, after the reload', async () => {
    backend();
    render(Tracker, { subFeature });
    await screen.findByText('Acme');

    await fireEvent.input(screen.getByLabelText('New client'), { target: { value: 'Gamma' } });
    await fireEvent.click(screen.getByRole('button', { name: 'Add client' }));

    expect(await screen.findByText('Gamma')).toBeTruthy();
  });

  it('drops a deleted client from the list', async () => {
    backend();
    render(Tracker, { subFeature });
    await screen.findByText('Acme');

    await fireEvent.click(screen.getByRole('button', { name: 'Delete client Acme' }));
    await fireEvent.click(screen.getByRole('alertdialog').querySelector('button:last-child') as HTMLButtonElement);

    await screen.findByText('No clients yet.');
    expect(screen.queryByText('Acme')).toBeNull();
  });

  it('shows the error when the lists cannot be loaded', async () => {
    mockIPC(() => {
      throw { kind: 'storage', message: 'The database failed: disk I/O error' };
    });
    render(Tracker, { subFeature });

    expect((await screen.findByRole('alert')).textContent).toContain('The database failed');
  });
});
