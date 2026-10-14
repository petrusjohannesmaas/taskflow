import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/svelte';
import { mockIPC } from '@tauri-apps/api/mocks';
import Totp from './Totp.svelte';
import { passwords } from './index';
import type { EntrySummary, TotpCode } from './api';

const subFeature = passwords.subFeatures[2];

const entry = (id: string, title: string, has_totp = true): EntrySummary => ({ id, title, username: `user-${id}`, group: '', has_totp });

const mail = entry('1', 'Mail', false);
const github = entry('2', 'GitHub');
const sharedA = entry('3', 'Shared login');
const sharedB = entry('4', 'Shared login');

const code = (value: string, overrides: Partial<TotpCode> = {}): TotpCode => ({
  code: value,
  valid_for: 20,
  period: 30,
  source: 'otp_field',
  ...overrides,
});

type Call = { cmd: string; args: unknown };

// An unlocked vault. `answer` makes the code for an entry id, and may throw.
function backend(entries: EntrySummary[], answer: (id: string) => TotpCode = (id) => code(`code-${id}`)) {
  const calls: Call[] = [];
  mockIPC((cmd, args) => {
    calls.push({ cmd, args });
    if (cmd === 'passwords_status') return { path: '/home/me/Passwords.kdbx', unlocked: true };
    if (cmd === 'passwords_search') {
      const query = ((args as { query: string }).query ?? '').toLowerCase();
      return entries.filter((e) => e.title.toLowerCase().includes(query));
    }
    if (cmd === 'passwords_totp') return answer((args as { id: string }).id);
    return undefined;
  });
  return calls;
}

const rows = () => screen.queryAllByRole('listitem');
const rowTitles = () => rows().map((li) => li.querySelector('span')?.textContent);
const search = () => screen.findByLabelText('Search entries');
const buttonIn = (row: HTMLElement) => within(row).getByRole('button') as HTMLButtonElement;

afterEach(() => {
  vi.useRealTimers();
});

describe('Totp', () => {
  it('lists only the entries that have TOTP settings', async () => {
    backend([mail, github, sharedA]);
    render(Totp, { subFeature });
    await search();

    expect(rowTitles()).toEqual(['GitHub', 'Shared login']);
  });

  it('counts the entries it can search in the placeholder', async () => {
    backend([mail, github, sharedA]);
    render(Totp, { subFeature });

    expect(((await search()) as HTMLInputElement).placeholder).toBe('Search 2 entries with a TOTP code');
  });

  it('explains which formats it reads when no entry has TOTP settings', async () => {
    backend([mail]);
    render(Totp, { subFeature });
    await search();

    expect(screen.getByText(/otp.*field.*TOTP Seed.*TOTP Settings/s)).toBeTruthy();
  });

  it('narrows the list as the user types, and says so when nothing matches', async () => {
    backend([github, sharedA]);
    render(Totp, { subFeature });
    await fireEvent.input(await search(), { target: { value: 'git' } });

    await waitFor(() => expect(rowTitles()).toEqual(['GitHub']));

    await fireEvent.input(await search(), { target: { value: 'zzz' } });

    expect(await screen.findByText('Nothing with a TOTP code matches that search.')).toBeTruthy();
  });

  it('asks for the code by entry id, shows it with its settings, and says Copied', async () => {
    const calls = backend([github], () => code('123456', { valid_for: 17, period: 30, source: 'otp_field' }));
    render(Totp, { subFeature });
    await search();

    await fireEvent.click(screen.getByRole('button', { name: 'Copy code' }));

    expect(await screen.findByText('123456')).toBeTruthy();
    expect(screen.getByText('17s left')).toBeTruthy();
    expect(screen.getByText('Copied. From otp field, 30s steps.')).toBeTruthy();
    expect(calls.find((c) => c.cmd === 'passwords_totp')?.args).toEqual({ id: '2' });
  });

  it('names the older fields when the code came from them', async () => {
    backend([github], () => code('12345678', { period: 60, source: 'legacy_fields' }));
    render(Totp, { subFeature });
    await search();

    await fireEvent.click(screen.getByRole('button', { name: 'Copy code' }));

    expect(await screen.findByText('Copied. From seed + settings, 60s steps.')).toBeTruthy();
  });

  it('counts the seconds down', async () => {
    backend([github], () => code('123456', { valid_for: 3 }));
    render(Totp, { subFeature });
    await search();
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });

    await fireEvent.click(screen.getByRole('button', { name: 'Copy code' }));
    await screen.findByText('3s left');

    vi.advanceTimersByTime(1000);
    expect(await screen.findByText('2s left')).toBeTruthy();

    vi.advanceTimersByTime(5000);
    expect(await screen.findByText('0s left')).toBeTruthy();
  });

  it('offers Copy again only on the entry whose code is shown, even when titles repeat', async () => {
    backend([sharedA, sharedB]);
    render(Totp, { subFeature });
    await search();
    const [first, second] = rows();

    await fireEvent.click(buttonIn(first));
    await screen.findByText('code-3');

    expect(buttonIn(first).textContent?.trim()).toBe('Copy again');
    expect(buttonIn(second).textContent?.trim()).toBe('Copy code');
  });

  it('moves Copy again to the other entry when its code is copied', async () => {
    backend([sharedA, sharedB]);
    render(Totp, { subFeature });
    await search();
    const [first, second] = rows();

    await fireEvent.click(buttonIn(first));
    await screen.findByText('code-3');
    await fireEvent.click(buttonIn(second));
    await screen.findByText('code-4');

    expect(buttonIn(first).textContent?.trim()).toBe('Copy code');
    expect(buttonIn(second).textContent?.trim()).toBe('Copy again');
  });

  it('shows the error, and no code or Copied, when the copy fails', async () => {
    backend([github], () => {
      throw { kind: 'storage', message: 'Could not reach the clipboard: no display' };
    });
    render(Totp, { subFeature });
    await search();

    await fireEvent.click(screen.getByRole('button', { name: 'Copy code' }));

    expect((await screen.findByRole('alert')).textContent).toBe('Could not reach the clipboard: no display');
    expect(screen.queryByText(/Copied\./)).toBeNull();
  });

  it('removes the code that was on screen when the next copy fails', async () => {
    let failing = false;
    backend([github, sharedA], (id) => {
      if (failing) throw { kind: 'storage', message: 'Could not reach the clipboard: no display' };
      return code(`code-${id}`);
    });
    render(Totp, { subFeature });
    await search();
    const [first, second] = rows();

    await fireEvent.click(buttonIn(first));
    await screen.findByText('code-2');
    failing = true;
    await fireEvent.click(buttonIn(second));

    await screen.findByRole('alert');
    expect(screen.queryByText('code-2')).toBeNull();
    expect(screen.queryByText(/Copied\./)).toBeNull();
  });
});
