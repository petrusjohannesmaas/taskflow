import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/svelte';
import TopBar from './TopBar.svelte';
import type { Activity, Client } from './api';

const clients: Client[] = [{ id: 1, name: 'Acme Ltd', timeblocks: 2 }];
const activities: Activity[] = [{ id: 7, name: 'Design', timeblocks: 0 }];

// A top bar that records what it passes up.
function harness(over: { description?: string; clientId?: number | ''; activityId?: number | ''; running?: boolean; hasTimer?: boolean; clock?: string } = {}) {
  const calls: { description: string[]; client: (number | '')[]; activity: (number | '')[]; commit: number; start: number; stop: number } = {
    description: [],
    client: [],
    activity: [],
    commit: 0,
    start: 0,
    stop: 0,
  };
  render(TopBar, {
    props: {
      description: over.description ?? '',
      clients,
      activities,
      clientId: over.clientId ?? '',
      activityId: over.activityId ?? '',
      running: over.running ?? false,
      hasTimer: over.hasTimer ?? over.running ?? false,
      clock: over.clock ?? '00:00:00',
      ondescription: (value: string) => calls.description.push(value),
      oncommit: () => (calls.commit += 1),
      onchooseclient: (id: number | '') => calls.client.push(id),
      onchooseactivity: (id: number | '') => calls.activity.push(id),
      onstart: () => (calls.start += 1),
      onstop: () => (calls.stop += 1),
      onaddclient: vi.fn(),
      onaddactivity: vi.fn(),
      ondeleteclient: vi.fn(),
      ondeleteactivity: vi.fn(),
    },
  });
  return calls;
}

describe('TopBar', () => {
  it('asks what you are working on', () => {
    harness();

    expect(screen.getByLabelText('What are you working on?')).toBeTruthy();
  });

  it('shows the description it is given', () => {
    harness({ description: 'Wrote the brief' });

    expect((screen.getByLabelText('What are you working on?') as HTMLInputElement).value).toBe('Wrote the brief');
  });

  it('passes a typed description up', async () => {
    const calls = harness();

    await fireEvent.input(screen.getByLabelText('What are you working on?'), { target: { value: 'Kick-off' } });

    expect(calls.description).toEqual(['Kick-off']);
  });

  it('shows the chosen client and activity', () => {
    harness({ clientId: 1, activityId: 7 });

    expect(screen.getByRole('button', { name: 'Client' }).textContent?.trim()).toBe('Acme Ltd');
    expect(screen.getByRole('button', { name: 'Activity' }).textContent?.trim()).toBe('Design');
  });

  it('passes a chosen client and activity up', async () => {
    const calls = harness();

    await fireEvent.click(screen.getByRole('button', { name: 'Client' }));
    await fireEvent.click(screen.getByRole('button', { name: 'Acme Ltd' }));
    await fireEvent.click(screen.getByRole('button', { name: 'Activity' }));
    await fireEvent.click(screen.getByRole('button', { name: 'Design' }));

    expect(calls.client).toEqual([1]);
    expect(calls.activity).toEqual([7]);
  });

  it('names the Time folder when a client is about to be deleted', async () => {
    harness({ clientId: 1 });
    await fireEvent.click(screen.getByRole('button', { name: 'Client' }));

    await fireEvent.click(screen.getByRole('button', { name: 'Delete client Acme Ltd' }));

    const dialog = await screen.findByRole('alertdialog');
    await waitFor(() => expect(dialog.textContent).toContain('~/Documents/Work/Acme Ltd/Time/'));
    expect(dialog.textContent).toContain('2 timeblocks');
  });

  it('counts one timeblock in the singular', async () => {
    render(TopBar, {
      props: {
        description: '',
        clients: [{ id: 1, name: 'Acme Ltd', timeblocks: 1 }],
        activities: [],
        clientId: '',
        activityId: '',
        running: false,
        hasTimer: false,
        clock: '00:00:00',
        ondescription: vi.fn(),
        oncommit: vi.fn(),
        onchooseclient: vi.fn(),
        onchooseactivity: vi.fn(),
        onstart: vi.fn(),
        onstop: vi.fn(),
        onaddclient: vi.fn(),
        onaddactivity: vi.fn(),
        ondeleteclient: vi.fn(),
        ondeleteactivity: vi.fn(),
      },
    });
    await fireEvent.click(screen.getByRole('button', { name: 'Client' }));

    await fireEvent.click(screen.getByRole('button', { name: 'Delete client Acme Ltd' }));

    expect((await screen.findByRole('alertdialog')).textContent).toContain('1 timeblock');
  });

  it('shows the activity count alone when an activity is about to be deleted', async () => {
    harness();
    await fireEvent.click(screen.getByRole('button', { name: 'Activity' }));

    await fireEvent.click(screen.getByRole('button', { name: 'Delete activity Design' }));

    const dialog = await screen.findByRole('alertdialog');
    expect(dialog.textContent).toContain('This also deletes its 0 timeblocks.');
  });

  it('shows the counter as it is given', () => {
    harness({ clock: '01:02:03' });

    expect(screen.getByRole('timer').textContent?.trim()).toBe('01:02:03');
  });

  it('offers Start and Stop, with Stop disabled while nothing is running', () => {
    harness();

    expect(screen.getByRole('button', { name: 'Start' })).toBeTruthy();
    expect((screen.getByRole('button', { name: 'Stop' }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('offers Pause and a live Stop while a run is going', () => {
    harness({ running: true });

    expect(screen.getByRole('button', { name: 'Pause' })).toBeTruthy();
    expect((screen.getByRole('button', { name: 'Stop' }) as HTMLButtonElement).disabled).toBe(false);
  });

  it('offers Start and a live Stop while a run is paused', () => {
    harness({ running: false, hasTimer: true });

    expect(screen.getByRole('button', { name: 'Start' })).toBeTruthy();
    expect((screen.getByRole('button', { name: 'Stop' }) as HTMLButtonElement).disabled).toBe(false);
  });

  it('passes Start and Stop up', async () => {
    const calls = harness({ running: true });

    await fireEvent.click(screen.getByRole('button', { name: 'Pause' }));
    await fireEvent.click(screen.getByRole('button', { name: 'Stop' }));

    expect(calls.start).toBe(1);
    expect(calls.stop).toBe(1);
  });

  it('passes a settled description up, which is when a run is told', async () => {
    const calls = harness();

    await fireEvent.input(screen.getByLabelText('What are you working on?'), { target: { value: 'Kick-off' } });
    expect(calls.commit).toBe(0);

    await fireEvent.change(screen.getByLabelText('What are you working on?'));

    expect(calls.commit).toBe(1);
  });
});