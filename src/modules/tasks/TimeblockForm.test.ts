import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/svelte';
import { mockIPC } from '@tauri-apps/api/mocks';
import TimeblockForm from './TimeblockForm.svelte';
import { todayIso } from './format';
import type { Activity, Client, Timeblock } from './api';

const clients: Client[] = [
  { id: 1, name: 'Acme', timeblocks: 0 },
  { id: 2, name: 'Beta', timeblocks: 0 },
];
const activities: Activity[] = [
  { id: 7, name: 'Design', timeblocks: 0 },
  { id: 8, name: 'Review', timeblocks: 0 },
];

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

function show(props: Record<string, unknown> = {}) {
  const onsaved = vi.fn();
  const oncancel = vi.fn();
  render(TimeblockForm, { clients, activities, onsaved, oncancel, ...props });
  return { onsaved, oncancel };
}

const field = (label: string) => screen.getByLabelText(label) as HTMLInputElement;
const select = (label: string) => screen.getByLabelText(label) as HTMLSelectElement;
const optionNames = (label: string) => [...select(label).options].map((o) => o.textContent?.trim());

async function fill(values: { activity?: string; client?: string; start?: string; end?: string; description?: string }) {
  if (values.activity) await fireEvent.change(select('Activity'), { target: { value: values.activity } });
  if (values.client) await fireEvent.change(select('Client'), { target: { value: values.client } });
  if (values.start) await fireEvent.input(field('Start'), { target: { value: values.start } });
  if (values.end) await fireEvent.input(field('End'), { target: { value: values.end } });
  if (values.description) await fireEvent.input(field('Description'), { target: { value: values.description } });
}

describe('TimeblockForm', () => {
  it('has a date that starts as today, times, two dropdowns and a description', () => {
    backend();
    show();

    expect(field('Date').value).toBe(todayIso());
    expect(field('Start').placeholder).toBe('HH:MM');
    expect(field('End').placeholder).toBe('HH:MM');
    expect(field('Description')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Add timeblock' })).toBeTruthy();
  });

  it('offers the activities and the clients in dropdowns', () => {
    backend();
    show();

    expect(optionNames('Activity')).toEqual(['Choose an activity', 'Design', 'Review']);
    expect(optionNames('Client')).toEqual(['Choose a client', 'Acme', 'Beta']);
  });

  it('saves the timeblock, tells the screen, and clears the times and the description', async () => {
    const calls = backend();
    const { onsaved } = show();

    await fill({ activity: '8', client: '2', start: '09:00', end: '10:30', description: '  Wrote the plan ' });
    await fireEvent.click(screen.getByRole('button', { name: 'Add timeblock' }));

    await waitFor(() => expect(onsaved).toHaveBeenCalledOnce());
    expect(calls).toEqual([
      {
        cmd: 'add_timeblock',
        args: {
          input: { client_id: 2, activity_id: 8, date: todayIso(), start: '09:00', end: '10:30', description: 'Wrote the plan' },
        },
      },
    ]);
    expect(field('Start').value).toBe('');
    expect(field('End').value).toBe('');
    expect(field('Description').value).toBe('');
    // The client, the activity and the date stay, for the next block.
    expect(select('Client').value).toBe('2');
    expect(select('Activity').value).toBe('8');
    expect(field('Date').value).toBe(todayIso());
  });

  it('accepts a description left empty', async () => {
    const calls = backend();
    show();

    await fill({ activity: '7', client: '1', start: '09:00', end: '10:00' });
    await fireEvent.click(screen.getByRole('button', { name: 'Add timeblock' }));

    await waitFor(() => expect(calls).toHaveLength(1));
    expect((calls[0].args.input as { description: string }).description).toBe('');
  });

  it('shows the refusal as it is, keeps what was typed, and does not tell the screen', async () => {
    backend({ kind: 'invalid', message: 'The end time must be after the start time.' });
    const { onsaved } = show();

    await fill({ activity: '7', client: '1', start: '10:00', end: '09:00' });
    await fireEvent.click(screen.getByRole('button', { name: 'Add timeblock' }));

    expect((await screen.findByRole('alert')).textContent).toBe('The end time must be after the start time.');
    expect(onsaved).not.toHaveBeenCalled();
    expect(field('Start').value).toBe('10:00');
    expect(field('End').value).toBe('09:00');
  });

  it('asks for a client and an activity before it calls the backend', async () => {
    const calls = backend();
    show();

    await fill({ start: '09:00', end: '10:00' });
    await fireEvent.click(screen.getByRole('button', { name: 'Add timeblock' }));

    expect((await screen.findByRole('alert')).textContent).toContain('Choose a client and an activity');
    expect(calls).toEqual([]);
  });

  it('says to add a client first when there is none', () => {
    backend();
    show({ clients: [] });

    expect(screen.getByText(/Add a client first/)).toBeTruthy();
    expect(screen.queryByLabelText('Start')).toBeNull();
  });

  it('says to add an activity first when there is none', () => {
    backend();
    show({ activities: [] });

    expect(screen.getByText(/Add an activity first/)).toBeTruthy();
    expect(screen.queryByLabelText('Start')).toBeNull();
  });

  it('says to add both when there are neither', () => {
    backend();
    show({ clients: [], activities: [] });

    expect(screen.getByText(/Add a client and an activity first/)).toBeTruthy();
  });

  describe('editing', () => {
    const existing: Timeblock = {
      id: 5,
      client_id: 1,
      client: 'Acme',
      activity_id: 7,
      activity: 'Design',
      date: '2026-10-09',
      start: '13:00',
      end: '14:15',
      description: 'Old notes',
    };

    it('starts from the timeblock as it is, with a Save button', () => {
      backend();
      show({ timeblock: existing, labelPrefix: 'Edit ' });

      expect(field('Edit Date').value).toBe('2026-10-09');
      expect(field('Edit Start').value).toBe('13:00');
      expect(field('Edit End').value).toBe('14:15');
      expect(select('Edit Activity').value).toBe('7');
      expect(select('Edit Client').value).toBe('1');
      expect(field('Edit Description').value).toBe('Old notes');
      expect(screen.getByRole('button', { name: 'Save' })).toBeTruthy();
    });

    it('sends an update with the id and calls onsaved', async () => {
      const calls = backend();
      const { onsaved } = show({ timeblock: existing, labelPrefix: 'Edit ' });

      await fireEvent.input(field('Edit End'), { target: { value: '15:00' } });
      await fireEvent.change(select('Edit Client'), { target: { value: '2' } });
      await fireEvent.click(screen.getByRole('button', { name: 'Save' }));

      await waitFor(() => expect(onsaved).toHaveBeenCalledOnce());
      expect(calls).toEqual([
        {
          cmd: 'update_timeblock',
          args: {
            id: 5,
            input: { client_id: 2, activity_id: 7, date: '2026-10-09', start: '13:00', end: '15:00', description: 'Old notes' },
          },
        },
      ]);
    });

    it('cancels without calling the backend', async () => {
      const calls = backend();
      const { oncancel } = show({ timeblock: existing, labelPrefix: 'Edit ' });

      await fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));

      expect(oncancel).toHaveBeenCalledOnce();
      expect(calls).toEqual([]);
    });
  });
});
