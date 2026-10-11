import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/svelte';
import { mockIPC } from '@tauri-apps/api/mocks';
import TimeblockList from './TimeblockList.svelte';
import type { Activity, Client, Timeblock } from './api';

const clients: Client[] = [{ id: 1, name: 'Acme', timeblocks: 2 }];
const activities: Activity[] = [{ id: 7, name: 'Design', timeblocks: 2 }];

const newer: Timeblock = {
  id: 2,
  client_id: 1,
  client: 'Acme',
  activity_id: 7,
  activity: 'Design',
  date: '2026-10-10',
  start: '13:00',
  end: '15:30',
  description: 'Wrote the plan',
};
const older: Timeblock = { ...newer, id: 1, date: '2026-10-09', start: '09:00', end: '09:45', description: '' };

type Call = { cmd: string; args: Record<string, unknown> };

function backend(failure?: { kind: string; message: string }) {
  const calls: Call[] = [];
  mockIPC((cmd, args) => {
    calls.push({ cmd, args: (args ?? {}) as Record<string, unknown> });
    if (failure) throw failure;
    return undefined;
  });
  return calls;
}

function show(timeblocks: Timeblock[]) {
  const onchange = vi.fn();
  render(TimeblockList, { timeblocks, clients, activities, onchange });
  return onchange;
}

describe('TimeblockList', () => {
  it('lists the timeblocks in the order it is given, newest first', () => {
    show([newer, older]);

    const items = screen.getAllByRole('listitem');
    expect(items).toHaveLength(2);
    expect(items[0].textContent).toContain('2026-10-10');
    expect(items[1].textContent).toContain('2026-10-09');
  });

  it('shows the times, the duration, the activity, the client and the description', () => {
    show([newer, older]);

    const first = within(screen.getAllByRole('listitem')[0]);
    expect(first.getByText('13:00 to 15:30')).toBeTruthy();
    expect(first.getByText('2 h 30 min')).toBeTruthy();
    expect(first.getByText('Design')).toBeTruthy();
    expect(first.getByText('Acme')).toBeTruthy();
    expect(first.getByText('Wrote the plan')).toBeTruthy();
    expect(within(screen.getAllByRole('listitem')[1]).getByText('45 min')).toBeTruthy();
  });

  it('says so when there are no timeblocks', () => {
    show([]);

    expect(screen.getByText('No timeblocks yet.')).toBeTruthy();
  });

  it('asks once before deleting, naming the timeblock, then deletes and reloads', async () => {
    const calls = backend();
    const onchange = show([newer, older]);

    await fireEvent.click(screen.getByRole('button', { name: 'Delete timeblock 2026-10-10 13:00' }));
    const dialog = screen.getByRole('alertdialog');
    expect(dialog.textContent).toContain('2026-10-10');
    expect(dialog.textContent).toContain('13:00 to 15:30');
    expect(calls).toEqual([]);
    await fireEvent.click(within(dialog).getByRole('button', { name: 'Delete' }));

    await waitFor(() => expect(onchange).toHaveBeenCalledOnce());
    expect(calls).toEqual([{ cmd: 'delete_timeblock', args: { id: 2 } }]);
  });

  it('deletes nothing when the user cancels', async () => {
    const calls = backend();
    const onchange = show([newer]);

    await fireEvent.click(screen.getByRole('button', { name: 'Delete timeblock 2026-10-10 13:00' }));
    await fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Cancel' }));

    expect(calls).toEqual([]);
    expect(onchange).not.toHaveBeenCalled();
  });

  it('shows the error and keeps the timeblock when the delete fails', async () => {
    backend({ kind: 'invalid', message: 'That timeblock no longer exists.' });
    show([newer]);

    await fireEvent.click(screen.getByRole('button', { name: 'Delete timeblock 2026-10-10 13:00' }));
    await fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Delete' }));

    expect((await screen.findByRole('alert')).textContent).toBe('That timeblock no longer exists.');
    expect(screen.getByText('Wrote the plan')).toBeTruthy();
  });

  it('opens the form on the row to edit, saves, and reloads', async () => {
    const calls = backend();
    const onchange = show([newer, older]);

    await fireEvent.click(screen.getByRole('button', { name: 'Edit timeblock 2026-10-10 13:00' }));
    await fireEvent.input(screen.getByLabelText('Edit End'), { target: { value: '16:00' } });
    await fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(onchange).toHaveBeenCalledOnce());
    expect(calls.map((c) => c.cmd)).toEqual(['update_timeblock']);
    expect(calls[0].args).toMatchObject({ id: 2, input: { end: '16:00', start: '13:00' } });
    expect(screen.queryByLabelText('Edit End')).toBeNull();
  });

  it('closes the form without saving when the user cancels the edit', async () => {
    const calls = backend();
    show([newer]);

    await fireEvent.click(screen.getByRole('button', { name: 'Edit timeblock 2026-10-10 13:00' }));
    await fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));

    expect(screen.queryByLabelText('Edit End')).toBeNull();
    expect(calls).toEqual([]);
  });
});
