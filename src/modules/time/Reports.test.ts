import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/svelte';
import { mockIPC } from '@tauri-apps/api/mocks';
import Reports from './Reports.svelte';
import { time } from './index';
import { toCsv, toJson, withMinutes } from './reports';

const subFeature = time.subFeatures[3];

const acme = { id: 1, name: 'Acme Ltd', timeblocks: 3 };
const beta = { id: 2, name: 'Beta', timeblocks: 1 };

const entries = [
  { date: '2026-10-05', start: '09:00', end: '10:30', activity: 'Design', description: 'Wrote the brief' },
  { date: '2026-10-06', start: '13:00', end: '13:45', activity: 'Admin', description: '' },
  { date: '2026-10-07', start: '08:00', end: '09:00', activity: 'Design', description: 'Review, "round 2"' },
];

type Call = { cmd: string; args: Record<string, unknown> };

function backend(options: { clients?: unknown[]; entries?: unknown[]; fail?: Record<string, { kind: string; message: string }> } = {}) {
  const calls: Call[] = [];
  mockIPC((cmd, args) => {
    calls.push({ cmd, args: (args ?? {}) as Record<string, unknown> });
    if (options.fail?.[cmd]) throw options.fail[cmd];
    if (cmd === 'list_clients') return options.clients ?? [acme, beta];
    if (cmd === 'report_entries') return options.entries ?? entries;
    if (cmd === 'save_report_csv') return '/work/Acme Ltd/Time/2026-10-01_2026-10-10.csv';
    return undefined;
  });
  return calls;
}

const reportCalls = (calls: Call[]) => calls.filter((c) => c.cmd === 'report_entries');
const client = () => screen.getByLabelText('Client') as HTMLSelectElement;
const start = () => screen.getByLabelText('Start date') as HTMLInputElement;
const end = () => screen.getByLabelText('End date') as HTMLInputElement;
const saveButton = () => screen.getByRole('button', { name: 'Save CSV' }) as HTMLButtonElement;

async function open() {
  render(Reports, { subFeature });
  await screen.findByLabelText('Client');
}

beforeEach(() => {
  // Only the date is frozen, so the timers the testing library uses still run.
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 9, 10, 12, 0));
});

afterEach(() => {
  vi.useRealTimers();
});

describe('Reports', () => {
  it('opens on the first client with a window from the 1st of this month to today', async () => {
    const calls = backend();
    await open();

    await waitFor(() => expect(reportCalls(calls)).toHaveLength(1));
    expect(client().value).toBe('1');
    expect(start().value).toBe('2026-10-01');
    expect(end().value).toBe('2026-10-10');
    expect(reportCalls(calls)[0].args).toEqual({ clientId: 1, from: '2026-10-01', to: '2026-10-10' });
  });

  it('offers every client in the dropdown', async () => {
    backend();
    await open();

    await waitFor(() => expect([...client().options].map((o) => o.textContent?.trim())).toEqual(['Acme Ltd', 'Beta']));
  });

  it('lists each activity with its total time, and the client total', async () => {
    backend();
    await open();

    const totals = within(await screen.findByRole('list', { name: 'Totals' }));
    const rows = totals.getAllByRole('listitem').map((li) => li.textContent);
    expect(rows[0]).toContain('Design');
    expect(rows[0]).toContain('2 h 30 min');
    expect(rows[0]).toContain('77%');
    expect(rows[1]).toContain('Admin');
    expect(rows[1]).toContain('45 min');
    expect(screen.getByTestId('overall-total').textContent).toContain('3 h 15 min');
  });

  it('draws a pie chart with one slice per activity', async () => {
    backend();
    await open();

    await screen.findByRole('img', { name: 'Time by activity' });
    expect(screen.getAllByTestId('slice')).toHaveLength(2);
  });

  it('shows a JSON object of every entry, with its minutes', async () => {
    backend();
    await open();

    const json = await screen.findByLabelText('Report JSON');
    expect(JSON.parse(json.textContent ?? '')).toEqual(JSON.parse(toJson('Acme Ltd', '2026-10-01', '2026-10-10', withMinutes(entries))));
    expect(JSON.parse(json.textContent ?? '').entries).toHaveLength(3);
  });

  it('shows a table of the same entries', async () => {
    backend();
    await open();

    const table = await screen.findByRole('table', { name: 'Entries' });
    const headers = within(table).getAllByRole('columnheader').map((h) => h.textContent);
    expect(headers).toEqual(['Date', 'Start', 'End', 'Duration', 'Activity', 'Description']);
    const rows = within(table).getAllByRole('row').slice(1);
    expect(rows).toHaveLength(3);
    expect([...rows[0].querySelectorAll('td')].map((td) => td.textContent)).toEqual([
      '2026-10-05',
      '09:00',
      '10:30',
      '1 h 30 min',
      'Design',
      'Wrote the brief',
    ]);
  });

  it('reloads for another client', async () => {
    const calls = backend();
    await open();
    await waitFor(() => expect(reportCalls(calls)).toHaveLength(1));

    await fireEvent.change(client(), { target: { value: '2' } });

    await waitFor(() => expect(reportCalls(calls)).toHaveLength(2));
    expect(reportCalls(calls)[1].args).toEqual({ clientId: 2, from: '2026-10-01', to: '2026-10-10' });
    expect(JSON.parse((await screen.findByLabelText('Report JSON')).textContent ?? '').client).toBe('Beta');
  });

  it('reloads when either date changes', async () => {
    const calls = backend();
    await open();
    await waitFor(() => expect(reportCalls(calls)).toHaveLength(1));

    await fireEvent.input(start(), { target: { value: '2026-09-15' } });
    await waitFor(() => expect(reportCalls(calls)).toHaveLength(2));
    await fireEvent.input(end(), { target: { value: '2026-09-30' } });
    await waitFor(() => expect(reportCalls(calls)).toHaveLength(3));

    expect(reportCalls(calls)[2].args).toEqual({ clientId: 1, from: '2026-09-15', to: '2026-09-30' });
  });

  it('shows a message and changes nothing when the end date is before the start date', async () => {
    const calls = backend();
    await open();
    await screen.findByRole('table', { name: 'Entries' });

    await fireEvent.input(end(), { target: { value: '2026-09-30' } });

    expect((await screen.findByRole('alert')).textContent).toContain("end date can't be before the start date");
    expect(reportCalls(calls)).toHaveLength(1);
    expect(within(screen.getByRole('table', { name: 'Entries' })).getAllByRole('row')).toHaveLength(4);
  });

  it('loads again, and clears the message, once the window is right', async () => {
    const calls = backend();
    await open();
    await screen.findByRole('table', { name: 'Entries' });
    await fireEvent.input(end(), { target: { value: '2026-09-30' } });
    await screen.findByRole('alert');

    await fireEvent.input(end(), { target: { value: '2026-10-20' } });

    await waitFor(() => expect(reportCalls(calls)).toHaveLength(2));
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('puts the JSON on the left of the chart, with Copy inside the block', async () => {
    backend();
    await open();

    const json = await screen.findByLabelText('Report JSON');
    const jsonSection = json.closest('section')!;
    const chart = screen.getByRole('region', { name: 'Activity totals' });
    expect(jsonSection.compareDocumentPosition(chart) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(jsonSection.contains(screen.getByRole('button', { name: 'Copy JSON' }))).toBe(true);
  });

  it('puts Save CSV under the chart total', async () => {
    backend();
    await open();
    await screen.findByLabelText('Report JSON');

    const total = screen.getByTestId('overall-total');
    expect(total.compareDocumentPosition(saveButton()) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('shows the JSON with tokens coloured from the accent palette', async () => {
    backend();
    await open();

    const json = await screen.findByLabelText('Report JSON');
    expect(json.querySelectorAll('span').length).toBeGreaterThan(0);
    expect(json.textContent).toContain('"client"');
  });

  it('copies the JSON and says "Copied"', async () => {
    backend();
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    await open();
    const json = (await screen.findByLabelText('Report JSON')).textContent;

    await fireEvent.click(screen.getByRole('button', { name: 'Copy JSON' }));

    expect(writeText).toHaveBeenCalledWith(json);
    expect(await screen.findByText('Copied')).toBeTruthy();
  });

  // The theme's accent text is chosen against the page, and in Light it is too
  // dark for the black block. The JSON key colour is chosen against black.
  it('writes "Copied" in the JSON key colour, which is readable on black', async () => {
    backend();
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: vi.fn().mockResolvedValue(undefined) }, configurable: true });
    await open();
    await screen.findByLabelText('Report JSON');

    await fireEvent.click(screen.getByRole('button', { name: 'Copy JSON' }));

    const copied = await screen.findByText('Copied');
    expect(copied.style.color).toBe('var(--json-key)');
    expect(copied.classList.contains('text-accent-text')).toBe(false);
  });

  it('says so when the clipboard refuses', async () => {
    backend();
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: vi.fn().mockRejectedValue(new Error('denied')) },
      configurable: true,
    });
    await open();
    await screen.findByLabelText('Report JSON');

    await fireEvent.click(screen.getByRole('button', { name: 'Copy JSON' }));

    expect((await screen.findByRole('alert')).textContent).toContain('Could not copy');
  });

  it('saves the CSV for the window on screen and shows the path', async () => {
    const calls = backend();
    await open();
    await screen.findByRole('table', { name: 'Entries' });

    await fireEvent.click(saveButton());

    expect(await screen.findByText(/Saved to \/work\/Acme Ltd\/Time\/2026-10-01_2026-10-10\.csv/)).toBeTruthy();
    expect(calls.find((c) => c.cmd === 'save_report_csv')?.args).toEqual({
      clientId: 1,
      from: '2026-10-01',
      to: '2026-10-10',
      contents: toCsv(withMinutes(entries)),
    });
  });

  it('shows the error when saving fails', async () => {
    backend({ fail: { save_report_csv: { kind: 'storage', message: 'Could not save /x: Permission denied' } } });
    await open();
    await screen.findByRole('table', { name: 'Entries' });

    await fireEvent.click(saveButton());

    expect((await screen.findByRole('alert')).textContent).toContain('Could not save');
    expect(screen.queryByText(/Saved to/)).toBeNull();
  });

  it('shows an empty state, and disables Save CSV, when the window has no entries', async () => {
    backend({ entries: [] });
    await open();

    expect(await screen.findByText('No timeblocks for this client in this window.')).toBeTruthy();
    expect(saveButton().disabled).toBe(true);
    expect(screen.queryByRole('table', { name: 'Entries' })).toBeNull();
    expect(screen.queryAllByTestId('slice')).toHaveLength(0);
  });

  it('shows an empty state, and disables Save CSV, when there are no clients', async () => {
    const calls = backend({ clients: [] });
    render(Reports, { subFeature });

    expect(await screen.findByText('No clients yet. Add one in Tracker.')).toBeTruthy();
    expect(saveButton().disabled).toBe(true);
    expect(reportCalls(calls)).toHaveLength(0);
  });

  it('shows the error when the report cannot be loaded', async () => {
    backend({ fail: { report_entries: { kind: 'storage', message: 'The database failed: disk I/O error' } } });
    await open();

    expect((await screen.findByRole('alert')).textContent).toContain('The database failed');
  });

  it('goes back to the client on screen when loading another client fails', async () => {
    mockIPC((cmd, args) => {
      if (cmd === 'list_clients') return [acme, beta];
      if (cmd === 'report_entries') {
        if ((args as { clientId: number }).clientId === 2) throw { kind: 'storage', message: 'The database failed: disk I/O error' };
        return entries;
      }
      return undefined;
    });
    await open();
    await screen.findByLabelText('Report JSON');

    await fireEvent.change(client(), { target: { value: '2' } });

    expect((await screen.findByRole('alert')).textContent).toContain('The database failed');
    expect(client().value).toBe('1');
    expect(JSON.parse(screen.getByLabelText('Report JSON').textContent ?? '').client).toBe('Acme Ltd');
  });
});
