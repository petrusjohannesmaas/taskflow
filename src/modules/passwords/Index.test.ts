import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/svelte';
import { mockIPC } from '@tauri-apps/api/mocks';
import Index from './Index.svelte';
import { passwords } from './index';
import type { EntrySummary } from './api';

const subFeature = passwords.subFeatures[0];

const mail: EntrySummary = { id: '1', title: 'Mail', username: 'alice', group: '', has_totp: false };
const github: EntrySummary = { id: '2', title: 'GitHub', username: 'octo', group: '', has_totp: true };
const staging: EntrySummary = { id: '3', title: 'Staging server', username: 'deploy', group: 'Work/Servers', has_totp: false };
const bare: EntrySummary = { id: '4', title: '', username: '', group: '', has_totp: false };

type Call = { cmd: string; args: unknown };

// An unlocked vault that filters by title, like the real search.
function backend(entries: EntrySummary[], options: { copyError?: { kind: string; message: string } } = {}) {
  const calls: Call[] = [];
  mockIPC((cmd, args) => {
    calls.push({ cmd, args });
    if (cmd === 'passwords_status') return { path: '/home/me/Passwords.kdbx', unlocked: true };
    if (cmd === 'passwords_search') {
      const query = ((args as { query: string }).query ?? '').toLowerCase();
      return entries.filter((e) => e.title.toLowerCase().includes(query));
    }
    if (cmd === 'passwords_copy_field' && options.copyError) throw options.copyError;
    return undefined;
  });
  return calls;
}

const titles = () => screen.queryAllByRole('listitem').map((li) => li.querySelector('span')?.textContent);
const search = () => screen.findByLabelText('Search entries') as Promise<HTMLInputElement>;

describe('Index', () => {
  it('lists every entry with its username and folder', async () => {
    backend([mail, staging, bare]);
    render(Index, { subFeature });

    await search();

    expect(titles()).toEqual(['Mail', 'Staging server', 'Untitled']);
    expect(screen.getByText(/deploy/).textContent).toContain('Work/Servers');
    expect(screen.getByText('no username')).toBeTruthy();
  });

  it('shows how many entries it can search', async () => {
    backend([mail, github, staging]);
    render(Index, { subFeature });

    expect((await search()).placeholder).toBe('Search 3 entries');
  });

  it('marks the entries that have a TOTP code', async () => {
    backend([mail, github]);
    render(Index, { subFeature });
    await search();

    const row = screen.getByText('GitHub').closest('li')!;

    expect(within(row).getByText('totp')).toBeTruthy();
    expect(within(screen.getByText('Mail').closest('li')!).queryByText('totp')).toBeNull();
  });

  it('asks the backend to narrow the list as the user types', async () => {
    const calls = backend([mail, github, staging]);
    render(Index, { subFeature });
    await fireEvent.input(await search(), { target: { value: 'git' } });

    await waitFor(() => expect(titles()).toEqual(['GitHub']));
    expect(calls.filter((c) => c.cmd === 'passwords_search').at(-1)?.args).toEqual({ query: 'git' });
  });

  it('says so when nothing matches', async () => {
    backend([mail]);
    render(Index, { subFeature });
    await fireEvent.input(await search(), { target: { value: 'zzz' } });

    expect(await screen.findByText('Nothing matches that search.')).toBeTruthy();
  });

  it('keeps only the entries with a TOTP code when the box is ticked, and counts them', async () => {
    backend([mail, github, staging]);
    render(Index, { subFeature });
    await search();

    expect(screen.getByText('(1)')).toBeTruthy();
    await fireEvent.click(screen.getByLabelText(/Only entries with a TOTP code/));

    expect(titles()).toEqual(['GitHub']);
  });

  it('copies a username by entry id and then says Copied', async () => {
    const calls = backend([mail]);
    render(Index, { subFeature });
    await search();

    await fireEvent.click(screen.getByRole('button', { name: 'User' }));

    expect(await screen.findByRole('button', { name: 'Copied' })).toBeTruthy();
    expect(calls.find((c) => c.cmd === 'passwords_copy_field')?.args).toEqual({ id: '1', field: 'username' });
  });

  it('copies a password by entry id', async () => {
    const calls = backend([mail]);
    render(Index, { subFeature });
    await search();

    await fireEvent.click(screen.getByRole('button', { name: 'Password' }));

    await screen.findByRole('button', { name: 'Copied' });
    expect(calls.find((c) => c.cmd === 'passwords_copy_field')?.args).toEqual({ id: '1', field: 'password' });
  });

  it('does not offer to copy a username that is not there', async () => {
    backend([bare]);
    render(Index, { subFeature });
    await search();

    expect((screen.getByRole('button', { name: 'User' }) as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByRole('button', { name: 'Password' }) as HTMLButtonElement).disabled).toBe(false);
  });

  it('shows the error when a copy fails, and no Copied', async () => {
    backend([mail], { copyError: { kind: 'storage', message: 'Could not reach the clipboard: no display' } });
    render(Index, { subFeature });
    await search();

    await fireEvent.click(screen.getByRole('button', { name: 'Password' }));

    expect((await screen.findByRole('alert')).textContent).toBe('Could not reach the clipboard: no display');
    expect(screen.queryByRole('button', { name: 'Copied' })).toBeNull();
  });

  it('clears an earlier error once a search works again', async () => {
    let failing = true;
    mockIPC((cmd, args) => {
      if (cmd === 'passwords_status') return { path: '/home/me/Passwords.kdbx', unlocked: true };
      if (cmd === 'passwords_search') {
        if ((args as { query: string }).query === 'bad' && failing) throw { kind: 'storage', message: 'Search failed' };
        return [mail];
      }
      return undefined;
    });
    render(Index, { subFeature });
    const box = await search();

    await fireEvent.input(box, { target: { value: 'bad' } });
    expect((await screen.findByRole('alert')).textContent).toBe('Search failed');

    failing = false;
    await fireEvent.input(box, { target: { value: 'mail' } });

    await waitFor(() => expect(screen.queryByRole('alert')).toBeNull());
  });
});
