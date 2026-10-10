import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/svelte';
import { mockIPC } from '@tauri-apps/api/mocks';
import ClientsActivitiesPanel from './ClientsActivitiesPanel.svelte';
import type { Activity, Client } from './api';

type Call = { cmd: string; args: Record<string, unknown> };

// Records every command. `fail` makes one command reject with the given error.
function backend(fail: Record<string, { kind: string; message: string }> = {}) {
  const calls: Call[] = [];
  mockIPC((cmd, args) => {
    calls.push({ cmd, args: (args ?? {}) as Record<string, unknown> });
    if (fail[cmd]) throw fail[cmd];
    return undefined;
  });
  return calls;
}

const acme: Client = { id: 1, name: 'Acme', timeblocks: 3 };
const beta: Client = { id: 2, name: 'Beta', timeblocks: 1 };
const design: Activity = { id: 7, name: 'Design', timeblocks: 2 };

function show(clients: Client[] = [], activities: Activity[] = []) {
  const onchange = vi.fn();
  render(ClientsActivitiesPanel, { clients, activities, onchange });
  return onchange;
}

const newClient = () => screen.getByLabelText('New client') as HTMLInputElement;
const newActivity = () => screen.getByLabelText('New activity') as HTMLInputElement;

describe('ClientsActivitiesPanel', () => {
  it('lists the clients and the activities, each with an add field', () => {
    show([acme, beta], [design]);

    const clients = within(screen.getByRole('region', { name: 'Clients' }));
    const activities = within(screen.getByRole('region', { name: 'Activities' }));
    expect(clients.getAllByRole('listitem').map((li) => li.textContent)).toEqual([
      expect.stringContaining('Acme'),
      expect.stringContaining('Beta'),
    ]);
    expect(activities.getByText('Design')).toBeTruthy();
    expect(newClient()).toBeTruthy();
    expect(newActivity()).toBeTruthy();
  });

  it('says when there are no clients or no activities yet', () => {
    show();

    expect(screen.getByText('No clients yet.')).toBeTruthy();
    expect(screen.getByText('No activities yet.')).toBeTruthy();
  });

  it('adds a client, clears the field and tells the screen to reload', async () => {
    const calls = backend();
    const onchange = show();

    await fireEvent.input(newClient(), { target: { value: 'Gamma Ltd' } });
    await fireEvent.click(screen.getByRole('button', { name: 'Add client' }));

    await waitFor(() => expect(onchange).toHaveBeenCalledOnce());
    expect(calls).toEqual([{ cmd: 'add_client', args: { name: 'Gamma Ltd' } }]);
    expect(newClient().value).toBe('');
  });

  it('shows a refused client name as it is, and adds nothing', async () => {
    backend({ add_client: { kind: 'invalid', message: 'The name can\'t contain a slash, because it is also a folder name.' } });
    const onchange = show();

    await fireEvent.input(newClient(), { target: { value: 'A/B' } });
    await fireEvent.click(screen.getByRole('button', { name: 'Add client' }));

    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toBe('The name can\'t contain a slash, because it is also a folder name.');
    expect(onchange).not.toHaveBeenCalled();
    expect(newClient().value).toBe('A/B');
  });

  it('shows the folder error when the Time folder cannot be created', async () => {
    backend({ add_client: { kind: 'storage', message: 'Could not create the Time folder /x/Acme/Time: Permission denied' } });
    const onchange = show();

    await fireEvent.input(newClient(), { target: { value: 'Acme' } });
    await fireEvent.click(screen.getByRole('button', { name: 'Add client' }));

    expect((await screen.findByRole('alert')).textContent).toContain('Could not create the Time folder');
    expect(onchange).not.toHaveBeenCalled();
  });

  it('adds an activity, and shows a refused activity name as it is', async () => {
    const calls = backend();
    const onchange = show();

    await fireEvent.input(newActivity(), { target: { value: 'Review' } });
    await fireEvent.click(screen.getByRole('button', { name: 'Add activity' }));
    await waitFor(() => expect(onchange).toHaveBeenCalledOnce());
    expect(calls).toEqual([{ cmd: 'add_activity', args: { name: 'Review' } }]);
    expect(newActivity().value).toBe('');

    backend({ add_activity: { kind: 'invalid', message: 'An activity named "Review" already exists.' } });
    await fireEvent.input(newActivity(), { target: { value: 'Review' } });
    await fireEvent.click(screen.getByRole('button', { name: 'Add activity' }));
    expect((await screen.findByRole('alert')).textContent).toBe('An activity named "Review" already exists.');
    expect(onchange).toHaveBeenCalledOnce();
  });

  it('asks once before deleting a client, naming the client, its timeblocks and its Time folder', async () => {
    const calls = backend();
    show([acme, beta]);

    await fireEvent.click(screen.getByRole('button', { name: 'Delete client Acme' }));

    const dialog = screen.getByRole('alertdialog');
    expect(dialog.textContent).toContain('Acme');
    expect(dialog.textContent).toContain('3 timeblocks');
    expect(dialog.textContent).toContain('~/Documents/Work/Acme/Time/');
    expect(dialog.textContent).toContain('CSV');
    expect(dialog.textContent).toContain('stays');
    expect(calls).toEqual([]);
  });

  it('says "1 timeblock" in the singular', async () => {
    backend();
    show([beta]);

    await fireEvent.click(screen.getByRole('button', { name: 'Delete client Beta' }));

    expect(screen.getByRole('alertdialog').textContent).toContain('1 timeblock,');
  });

  it('deletes the client after the user confirms, then reloads', async () => {
    const calls = backend();
    const onchange = show([acme]);

    await fireEvent.click(screen.getByRole('button', { name: 'Delete client Acme' }));
    await fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Delete' }));

    await waitFor(() => expect(onchange).toHaveBeenCalledOnce());
    expect(calls).toEqual([{ cmd: 'delete_client', args: { id: 1 } }]);
    expect(screen.queryByRole('alertdialog')).toBeNull();
  });

  it('deletes nothing when the user cancels', async () => {
    const calls = backend();
    const onchange = show([acme]);

    await fireEvent.click(screen.getByRole('button', { name: 'Delete client Acme' }));
    await fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Cancel' }));

    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(calls).toEqual([]);
    expect(onchange).not.toHaveBeenCalled();
  });

  it('shows the error and keeps the client when the delete fails', async () => {
    backend({ delete_client: { kind: 'storage', message: 'Could not delete the Time folder /x: Permission denied' } });
    const onchange = show([acme]);

    await fireEvent.click(screen.getByRole('button', { name: 'Delete client Acme' }));
    await fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Delete' }));

    expect((await screen.findByRole('alert')).textContent).toContain('Could not delete the Time folder');
    expect(onchange).not.toHaveBeenCalled();
  });

  it('asks once before deleting an activity and shows its timeblock count', async () => {
    const calls = backend();
    const onchange = show([], [design]);

    await fireEvent.click(screen.getByRole('button', { name: 'Delete activity Design' }));
    const dialog = screen.getByRole('alertdialog');
    expect(dialog.textContent).toContain('Design');
    expect(dialog.textContent).toContain('2 timeblocks');
    expect(calls).toEqual([]);

    await fireEvent.click(within(dialog).getByRole('button', { name: 'Delete' }));
    await waitFor(() => expect(onchange).toHaveBeenCalledOnce());
    expect(calls).toEqual([{ cmd: 'delete_activity', args: { id: 7 } }]);
  });

  it('does not delete an activity when the user cancels', async () => {
    const calls = backend();
    show([], [design]);

    await fireEvent.click(screen.getByRole('button', { name: 'Delete activity Design' }));
    await fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Cancel' }));

    expect(calls).toEqual([]);
  });
});
