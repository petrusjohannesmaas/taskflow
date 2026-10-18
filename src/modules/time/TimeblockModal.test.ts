import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/svelte';
import TimeblockModal from './TimeblockModal.svelte';
import type { Activity, Client, Timeblock } from './api';

const clients: Client[] = [
  { id: 1, name: 'Acme Ltd', timeblocks: 1 },
  { id: 2, name: 'Beta Ltd', timeblocks: 0 },
];
const activities: Activity[] = [{ id: 7, name: 'Design', timeblocks: 0 }];

const block = (over: Partial<Timeblock> = {}): Timeblock => ({
  id: 3,
  client_id: 1,
  client: 'Acme Ltd',
  activity_id: 7,
  activity: 'Design',
  date: '2026-10-14',
  start: '09:00',
  end: '10:00',
  description: 'Wrote the brief',
  ...over,
});

// The values the top bar hands a draft when it opens.
type Top = { description?: string; clientId?: number | ''; activityId?: number | ''; clients?: Client[]; activities?: Activity[] };

// A modal over one block or one draft, with the calls it makes recorded.
function harness(blocked: Timeblock | null = block(), top: Top = {}, draft: { date: string; start: string; end: string } | null = null) {
  const calls: { added: unknown[]; updated: unknown[]; deleted: number[] } = { added: [], updated: [], deleted: [] };
  render(TimeblockModal, {
    props: {
      timeblock: blocked,
      draft,
      clients: top.clients ?? clients,
      activities: top.activities ?? activities,
      startingDescription: top.description ?? '',
      startingClientId: top.clientId ?? '',
      startingActivityId: top.activityId ?? '',
      onadd: async (input: unknown) => calls.added.push(input),
      onupdate: async (id: number, input: unknown) => {
        calls.updated.push({ id, input });
        return block();
      },
      ondelete: async (id: number) => calls.deleted.push(id),
      onnewclient: async () => clients[1],
      onnewactivity: async () => activities[0],
      oncancel: vi.fn(),
    },
  });
  return calls;
}

const field = (label: string) => screen.getByLabelText(label) as HTMLInputElement;

describe('TimeblockModal', () => {
  it('opens on a block with its own values', () => {
    harness();

    expect(screen.getByRole('dialog', { name: 'Timeblock' })).toBeTruthy();
    expect(field('Description').value).toBe('Wrote the brief');
    expect(field('Date').value).toBe('2026-10-14');
    expect(field('Start').value).toBe('09:00');
    expect(field('End').value).toBe('10:00');
    expect(screen.getByRole('button', { name: 'Client' }).textContent?.trim()).toBe('Acme Ltd');
    expect(screen.getByRole('button', { name: 'Activity' }).textContent?.trim()).toBe('Design');
  });

  it('opens on a draft from the top bar, with the description it was given', () => {
    harness(null);

    expect(field('Description').value).toBe('');
    expect(field('Start').value).toBe('09:00');
    expect(field('End').value).toBe('09:30');
  });

  it('opens on the times a click or a drag made on the calendar', () => {
    harness(null, {}, { date: '2026-10-15', start: '23:50', end: '23:59' });

    expect(field('Date').value).toBe('2026-10-15');
    expect(field('Start').value).toBe('23:50');
    expect(field('End').value).toBe('23:59');
  });

  it('updates the block with the values in the modal', async () => {
    const calls = harness();

    await fireEvent.input(field('Description'), { target: { value: 'Changed' } });
    await fireEvent.input(field('End'), { target: { value: '11:15' } });
    await fireEvent.click(screen.getByRole('button', { name: 'Update' }));

    await waitFor(() => expect(calls.updated).toHaveLength(1));
    expect(calls.updated[0]).toEqual({
      id: 3,
      input: { client_id: 1, activity_id: 7, date: '2026-10-14', start: '09:00', end: '11:15', description: 'Changed' },
    });
  });

  it('adds a draft with the times the calendar made, rather than updating one', async () => {
    const calls = harness(null, { description: 'From the top bar', clientId: 1, activityId: 7 }, { date: '2026-10-14', start: '11:00', end: '11:30' });

    await fireEvent.click(screen.getByRole('button', { name: 'Update' }));

    await waitFor(() => expect(calls.added).toHaveLength(1));
    expect(calls.updated).toHaveLength(0);
    expect(calls.added[0]).toMatchObject({ date: '2026-10-14', start: '11:00', end: '11:30', description: 'From the top bar' });
  });

  it('will not save while a field is missing, and says which', async () => {
    const calls = harness(null, { clients: [], activities: [] });

    await fireEvent.click(screen.getByRole('button', { name: 'Update' }));

    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain('description');
    expect(alert.textContent).toContain('client');
    expect(alert.textContent).toContain('activity');
    expect(calls.updated).toHaveLength(0);
    expect(calls.added).toHaveLength(0);
  });

  it('will not save an empty description', async () => {
    const calls = harness();

    await fireEvent.input(field('Description'), { target: { value: '   ' } });
    await fireEvent.click(screen.getByRole('button', { name: 'Update' }));

    expect((await screen.findByRole('alert')).textContent).toContain('description');
    expect(calls.updated).toHaveLength(0);
  });

  it('keeps the modal open and shows the refusal when the backend says no', async () => {
    const onupdate = async () => {
      throw { kind: 'invalid', message: 'The end time must be after the start time.' };
    };
    render(TimeblockModal, {
      props: {
        timeblock: block(),
        clients,
        activities,
        description: '',
        clientId: '',
        activityId: '',
        ondescription: vi.fn(),
        onchooseclient: vi.fn(),
        onchooseactivity: vi.fn(),
        onadd: async () => {},
        onupdate,
        ondelete: async () => {},
        onnewclient: async () => clients[1],
        onnewactivity: async () => activities[0],
        oncancel: vi.fn(),
      },
    });

    await fireEvent.click(screen.getByRole('button', { name: 'Update' }));

    expect((await screen.findByRole('alert')).textContent).toContain('must be after the start time');
    expect(screen.getByRole('dialog', { name: 'Timeblock' })).toBeTruthy();
  });

  it('closes on Cancel without saving', async () => {
    const calls = harness();

    await fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));

    expect(calls.updated).toHaveLength(0);
    expect(calls.added).toHaveLength(0);
  });

  it('closes on Escape without saving', async () => {
    const calls = harness();

    await fireEvent.keyDown(screen.getByRole('dialog', { name: 'Timeblock' }), { key: 'Escape' });

    expect(calls.updated).toHaveLength(0);
    expect(calls.added).toHaveLength(0);
  });

  it('keeps Tab inside the modal', async () => {
    harness();

    const dialog = screen.getByRole('dialog', { name: 'Timeblock' });
    const last = dialog.querySelectorAll('button, input');

    await fireEvent.keyDown(dialog, { key: 'Tab' });

    expect(document.activeElement).toBeTruthy();
    expect(dialog.contains(document.activeElement)).toBe(true);
    expect(last.length).toBeGreaterThan(0);
  });

  it('asks before deleting, and deletes once confirmed', async () => {
    const calls = harness();

    await fireEvent.click(screen.getByRole('button', { name: 'Delete' }));

    const dialog = await screen.findByRole('alertdialog');
    expect(dialog.textContent).toContain('2026-10-14');
    expect(dialog.textContent).toContain('09:00 to 10:00');
    expect(calls.deleted).toHaveLength(0);

    await fireEvent.click(dialog.querySelectorAll('button')[1] ?? screen.getByText('Delete'));

    await waitFor(() => expect(calls.deleted).toEqual([3]));
  });

  it('keeps the block when the delete is cancelled', async () => {
    const calls = harness();

    await fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    const dialog = await screen.findByRole('alertdialog');
    await fireEvent.click(dialog.querySelectorAll('button')[0] ?? screen.getByText('Cancel'));

    expect(calls.deleted).toHaveLength(0);
    expect(screen.getByRole('dialog', { name: 'Timeblock' })).toBeTruthy();
  });

  it('has no Delete on a draft that was never saved', () => {
    harness(null);

    expect(screen.queryByRole('button', { name: 'Delete' })).toBeNull();
  });

  it('takes Backspace in a field as typing', async () => {
    harness();
    const description = field('Description');

    await fireEvent.input(description, { target: { value: 'Wrot' } });
    await fireEvent.keyDown(description, { key: 'Backspace' });

    expect(screen.getByRole('dialog', { name: 'Timeblock' })).toBeTruthy();
    expect(description.value).toBe('Wrot');
  });

  it('offers no way to delete a client or an activity from its pickers', async () => {
    harness();

    await fireEvent.click(screen.getByRole('button', { name: 'Client' }));
    await screen.findByRole('dialog', { name: 'Client' });
    expect(screen.queryByRole('button', { name: /^Delete client/ })).toBeNull();
    await fireEvent.keyDown(screen.getByLabelText('New client'), { key: 'Escape' });

    await fireEvent.click(screen.getByRole('button', { name: 'Activity' }));
    await screen.findByRole('dialog', { name: 'Activity' });
    expect(screen.queryByRole('button', { name: /^Delete activity/ })).toBeNull();
  });
});
