import { describe, expect, it } from 'vitest';
import { mockIPC } from '@tauri-apps/api/mocks';
import { listTimeblocks, pauseTimer, startTimer, stopTimer, timerState, updateTimer } from './api';

// Tauri turns a Rust argument such as `client_id` into `clientId`, but a struct
// sent as one argument keeps the names of its fields. `mockIPC` sees exactly
// what the backend would be given, so it catches a wrong name.
function capture() {
  const calls: { cmd: string; args: Record<string, unknown> | undefined }[] = [];
  mockIPC((cmd, args) => {
    calls.push({ cmd, args: args as Record<string, unknown> | undefined });
    return undefined;
  });
  return calls;
}

const input = { description: 'Wrote the brief', client_id: 1, activity_id: 2 };

describe('the tracker api', () => {
  it('asks for a window of timeblocks by its two dates', async () => {
    const calls = capture();

    await listTimeblocks('2026-10-12', '2026-10-18');

    expect(calls).toEqual([{ cmd: 'list_timeblocks', args: { from: '2026-10-12', to: '2026-10-18' } }]);
  });

  it('starts a timer with its input as one struct', async () => {
    const calls = capture();

    await startTimer(input);

    expect(calls).toEqual([{ cmd: 'start_timer', args: { input } }]);
  });

  it('reads the timer state with no arguments', async () => {
    const calls = capture();

    await timerState();

    expect(calls).toEqual([{ cmd: 'timer_state', args: {} }]);
  });

  it('pauses and stops with no arguments', async () => {
    const calls = capture();

    await pauseTimer();
    await stopTimer();

    expect(calls).toEqual([
      { cmd: 'pause_timer', args: {} },
      { cmd: 'stop_timer', args: {} },
    ]);
  });

  it('updates a timer with its change as one struct', async () => {
    const calls = capture();

    await updateTimer({ ...input, start: '08:30' });

    expect(calls).toEqual([{ cmd: 'update_timer', args: { update: { ...input, start: '08:30' } } }]);
  });

  it('sends a null start as no start at all', async () => {
    const calls = capture();

    await updateTimer({ ...input, start: null });

    expect(calls[0].args).toEqual({ update: { ...input, start: null } });
  });
});