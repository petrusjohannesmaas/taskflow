import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { vaultSearch } from './search';
import { searchEntries } from './api';
import type { EntrySummary } from './api';

vi.mock('./api', () => ({ searchEntries: vi.fn() }));

const entry = (title: string): EntrySummary => ({ id: title, title, username: '', group: '', has_totp: false });

const asked = vi.mocked(searchEntries);

beforeEach(() => {
  vi.useFakeTimers();
  asked.mockReset();
  asked.mockImplementation(async (query) => [entry(query)]);
});

afterEach(() => {
  vi.useRealTimers();
});

describe('vaultSearch', () => {
  it('waits 150 ms after the last keystroke, then asks the backend once with the last query', async () => {
    const search = vaultSearch();

    const results = search('g');
    void search('gi');
    void search('git');

    await vi.advanceTimersByTimeAsync(149);
    expect(asked).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(1);
    expect(asked).toHaveBeenCalledTimes(1);
    expect(asked).toHaveBeenCalledWith('git');
    await expect(results).resolves.toEqual([entry('git')]);
  });

  it('answers every search in a burst, so none stays pending', async () => {
    const search = vaultSearch();
    let settled = 0;

    const all = [search('a'), search('ab'), search('abc')].map((promise) => promise.then(() => settled++));
    await vi.advanceTimersByTimeAsync(150);
    await Promise.all(all);

    expect(settled).toBe(3);
  });

  it('rejects every search in a burst when the backend fails', async () => {
    asked.mockRejectedValue({ kind: 'invalid', message: 'No database is open' });
    const search = vaultSearch();

    const first = expect(search('a')).rejects.toEqual({ kind: 'invalid', message: 'No database is open' });
    const second = expect(search('ab')).rejects.toEqual({ kind: 'invalid', message: 'No database is open' });
    await vi.advanceTimersByTimeAsync(150);

    await first;
    await second;
  });

  it('asks again for a search typed after the first one was answered', async () => {
    const search = vaultSearch();

    const first = search('a');
    await vi.advanceTimersByTimeAsync(150);
    await first;
    const second = search('b');
    await vi.advanceTimersByTimeAsync(150);

    await expect(second).resolves.toEqual([entry('b')]);
    expect(asked).toHaveBeenCalledTimes(2);
  });

  it('keeps one screen from cancelling another screen\'s pending search', async () => {
    const mine = vaultSearch();
    const theirs = vaultSearch();

    const a = mine('a');
    const b = theirs('b');
    await vi.advanceTimersByTimeAsync(150);

    await expect(a).resolves.toEqual([entry('a')]);
    await expect(b).resolves.toEqual([entry('b')]);
  });

  it('never lets the answer to an older search replace the answer to a newer one', async () => {
    const answers: ((entries: EntrySummary[]) => void)[] = [];
    asked.mockImplementation(() => new Promise((resolve) => answers.push(resolve)));
    const search = vaultSearch();

    const older = search('a');
    await vi.advanceTimersByTimeAsync(150);
    const newer = search('ab');
    await vi.advanceTimersByTimeAsync(150);

    // The first request is still out when the second search is due.
    answers[0]([entry('answer to a')]);
    await vi.advanceTimersByTimeAsync(0);
    expect(asked).toHaveBeenLastCalledWith('ab');

    answers[1]([entry('answer to ab')]);

    await expect(newer).resolves.toEqual([entry('answer to ab')]);
    await expect(older).resolves.toEqual([entry('answer to ab')]);
  });
});
