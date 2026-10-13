import { describe, expect, it, vi } from 'vitest';
import { createRawSnippet } from 'svelte';
import { fireEvent, render, screen, waitFor } from '@testing-library/svelte';
import VaultGate from './VaultGate.svelte';
import { fakeStore } from '../../test/fake-store';
import { passwords } from './index';
import type { EntrySummary } from './api';

const subFeature = passwords.subFeatures[0];

const entry: EntrySummary = { id: 'a', title: 'Mail', username: 'alice', group: '', has_totp: false };

type Options = {
  // The path the store remembers from an earlier launch.
  saved?: string;
  // What the vault already holds when the screen opens.
  status?: { path: string; unlocked: boolean };
  // The files the dialog hands back, one per press. null is a cancel.
  picks?: (string | null)[];
  // Paths that cannot be opened.
  missing?: string[];
  // Whether the master password is accepted.
  accepts?: boolean;
};

// A backend with the dialog, the store and the Passwords commands.
function backend(options: Options = {}) {
  const picks = [...(options.picks ?? [])];
  const calls: { cmd: string; args: unknown }[] = [];

  const store = fakeStore(options.saved ? { vaultPath: options.saved } : {}, (cmd, args) => {
    calls.push({ cmd, args });
    const a = (args ?? {}) as Record<string, unknown>;
    switch (cmd) {
      case 'plugin:dialog|open':
        return picks.shift() ?? null;
      case 'passwords_status':
        return options.status ?? { path: '', unlocked: false };
      case 'passwords_open':
        if (options.missing?.includes(a.path as string)) {
          throw { kind: 'storage', message: `Could not read ${a.path}: No such file or directory (os error 2)` };
        }
        return undefined;
      case 'passwords_unlock':
        if (options.accepts === false) throw { kind: 'invalid', message: 'Wrong master password' };
        return [entry];
      case 'passwords_search':
        return [entry];
      default:
        return undefined;
    }
  });

  return { calls, store };
}

function renderGate(onunlock = vi.fn()) {
  const children = createRawSnippet(() => ({ render: () => '<p>vault contents</p>' }));
  render(VaultGate, { subFeature, onunlock, children });
  return onunlock;
}

const chooseFile = () => screen.findByRole('button', { name: 'Choose file' });
const password = () => screen.getByLabelText('Master password') as HTMLInputElement;
const opened = (calls: { cmd: string; args: unknown }[]) =>
  calls.filter((c) => c.cmd === 'passwords_open').map((c) => (c.args as { path: string }).path);

describe('VaultGate', () => {
  it('offers Choose file, and no box to type a path in, when no file is known', async () => {
    backend();
    renderGate();

    expect(await chooseFile()).toBeTruthy();
    expect(screen.queryByRole('textbox')).toBeNull();
    expect(screen.queryByLabelText('KeePass database')).toBeNull();
  });

  it('opens the chosen file, names it in the unlock form and remembers its path', async () => {
    const { calls, store } = backend({ picks: ['/home/me/Passwords.kdbx'] });
    renderGate();

    await fireEvent.click(await chooseFile());

    expect(await screen.findByText('Passwords.kdbx')).toBeTruthy();
    expect(opened(calls)).toEqual(['/home/me/Passwords.kdbx']);
    await waitFor(() => expect(store.saves).toEqual([{ vaultPath: '/home/me/Passwords.kdbx' }]));
  });

  it('changes nothing when the dialog is cancelled', async () => {
    const { calls, store } = backend({ picks: [null] });
    renderGate();

    await fireEvent.click(await chooseFile());

    expect(await chooseFile()).toBeTruthy();
    expect(opened(calls)).toEqual([]);
    expect(store.saves).toEqual([]);
  });

  it('does not remember a path that failed to open', async () => {
    const { store } = backend({ picks: ['/home/me/Gone.kdbx'], missing: ['/home/me/Gone.kdbx'] });
    renderGate();

    await fireEvent.click(await chooseFile());

    expect((await screen.findByRole('alert')).textContent).toContain('Gone.kdbx');
    expect(store.saves).toEqual([]);
    expect(await chooseFile()).toBeTruthy();
  });

  it('opens the remembered file on its own and asks only for the master password', async () => {
    const { calls } = backend({ saved: '/home/me/Passwords.kdbx' });
    renderGate();

    expect(await screen.findByLabelText('Master password')).toBeTruthy();
    expect(screen.getByText('Passwords.kdbx')).toBeTruthy();
    expect(opened(calls)).toEqual(['/home/me/Passwords.kdbx']);
    expect(screen.queryByRole('button', { name: 'Choose file' })).toBeNull();
  });

  it('does not open the remembered file again when the vault already holds one', async () => {
    const { calls } = backend({
      saved: '/home/me/Old.kdbx',
      status: { path: '/home/me/Passwords.kdbx', unlocked: false },
    });
    renderGate();

    expect(await screen.findByText('Passwords.kdbx')).toBeTruthy();
    expect(opened(calls)).toEqual([]);
  });

  it('names the missing file and offers Choose file when the remembered file is gone', async () => {
    backend({ saved: '/home/me/Gone.kdbx', missing: ['/home/me/Gone.kdbx'] });
    renderGate();

    expect((await screen.findByRole('alert')).textContent).toContain('/home/me/Gone.kdbx');
    expect(await chooseFile()).toBeTruthy();
    expect(screen.queryByLabelText('Master password')).toBeNull();
  });

  it('keeps the remembered path when its file is missing, in case the drive is not mounted', async () => {
    const { store } = backend({ saved: '/home/me/Gone.kdbx', missing: ['/home/me/Gone.kdbx'] });
    renderGate();
    await chooseFile();

    expect(store.data.get('vaultPath')).toBe('/home/me/Gone.kdbx');
  });

  it('replaces the remembered file when another one is chosen', async () => {
    const { store } = backend({ saved: '/home/me/Old.kdbx', picks: ['/home/me/New.kdbx'] });
    renderGate();
    await screen.findByText('Old.kdbx');

    await fireEvent.click(screen.getByRole('button', { name: 'Choose another file' }));

    expect(await screen.findByText('New.kdbx')).toBeTruthy();
    expect(store.data.get('vaultPath')).toBe('/home/me/New.kdbx');
  });

  it('keeps the current file when the dialog for another file is cancelled', async () => {
    backend({ saved: '/home/me/Old.kdbx', picks: [null] });
    renderGate();
    await screen.findByText('Old.kdbx');

    await fireEvent.click(screen.getByRole('button', { name: 'Choose another file' }));

    expect(screen.getByText('Old.kdbx')).toBeTruthy();
    expect(screen.getByLabelText('Master password')).toBeTruthy();
  });

  it('shows the contents and hands over the entries after the right master password', async () => {
    backend({ saved: '/home/me/Passwords.kdbx' });
    const onunlock = renderGate();
    await screen.findByLabelText('Master password');

    await fireEvent.input(password(), { target: { value: 'fixture-password' } });
    await fireEvent.click(screen.getByRole('button', { name: 'Unlock' }));

    expect(await screen.findByText('vault contents')).toBeTruthy();
    expect(onunlock).toHaveBeenCalledWith([entry]);
  });

  it('shows the message and stays locked after a wrong master password, and clears the field', async () => {
    backend({ saved: '/home/me/Passwords.kdbx', accepts: false });
    renderGate();
    await screen.findByLabelText('Master password');

    await fireEvent.input(password(), { target: { value: 'wrong' } });
    await fireEvent.click(screen.getByRole('button', { name: 'Unlock' }));

    expect((await screen.findByRole('alert')).textContent).toBe('Wrong master password');
    expect(screen.queryByText('vault contents')).toBeNull();
    await waitFor(() => expect(password().value).toBe(''));
  });

  it('skips the password when the vault is already unlocked', async () => {
    backend({ status: { path: '/home/me/Passwords.kdbx', unlocked: true } });
    const onunlock = renderGate();

    expect(await screen.findByText('vault contents')).toBeTruthy();
    expect(onunlock).toHaveBeenCalledWith([entry]);
    expect(screen.queryByLabelText('Master password')).toBeNull();
  });
});
