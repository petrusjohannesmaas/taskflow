import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/svelte';
import { mockIPC } from '@tauri-apps/api/mocks';
import ApiKeys from './ApiKeys.svelte';
import { keyAction } from '../../lib/keys';
import { settings } from './index';

const apiKeys = settings.subFeatures[1];

type Call = { cmd: string; args: unknown };

// A backend with one key slot. `fail` makes every command reject.
function backend(options: { saved?: boolean; fail?: { kind: string; message: string } } = {}) {
  const calls: Call[] = [];
  let saved = options.saved ?? false;
  mockIPC((cmd, args) => {
    calls.push({ cmd, args });
    if (options.fail) throw options.fail;
    if (cmd === 'todoist_key_status') return { saved };
    if (cmd === 'save_todoist_key') saved = true;
    if (cmd === 'remove_todoist_key') saved = false;
    return undefined;
  });
  return calls;
}

const field = () => screen.getByLabelText('Todoist API key') as HTMLInputElement;
const save = () => screen.getByRole('button', { name: 'Save' }) as HTMLButtonElement;

describe('ApiKeys', () => {
  it('shows an empty key field and a Save button when no key is saved', async () => {
    backend();
    render(ApiKeys, { subFeature: apiKeys });

    expect(await screen.findByLabelText('Todoist API key')).toBeTruthy();
    expect(field().value).toBe('');
    expect(save()).toBeTruthy();
    expect(screen.queryByText('Key saved')).toBeNull();
  });

  it('keeps Save disabled while the field is empty or only spaces', async () => {
    backend();
    render(ApiKeys, { subFeature: apiKeys });
    await screen.findByLabelText('Todoist API key');

    expect(save().disabled).toBe(true);
    await fireEvent.input(field(), { target: { value: '   ' } });
    expect(save().disabled).toBe(true);
    await fireEvent.input(field(), { target: { value: 'abc' } });
    expect(save().disabled).toBe(false);
  });

  it('hides what is typed', async () => {
    backend();
    render(ApiKeys, { subFeature: apiKeys });
    await screen.findByLabelText('Todoist API key');

    expect(field().type).toBe('password');
  });

  it('sends the trimmed key, then shows "Key saved" with a Remove button and no key', async () => {
    const calls = backend();
    render(ApiKeys, { subFeature: apiKeys });
    await screen.findByLabelText('Todoist API key');

    await fireEvent.input(field(), { target: { value: '  secret-key-123 ' } });
    await fireEvent.click(save());

    expect(await screen.findByText('Key saved')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Remove' })).toBeTruthy();
    expect(calls.find((c) => c.cmd === 'save_todoist_key')?.args).toEqual({ key: 'secret-key-123' });
    expect(screen.queryByLabelText('Todoist API key')).toBeNull();
    expect(document.body.innerHTML).not.toContain('secret-key-123');
  });

  it('shows "Key saved" when the backend already holds a key, without asking for it', async () => {
    const calls = backend({ saved: true });
    render(ApiKeys, { subFeature: apiKeys });

    expect(await screen.findByText('Key saved')).toBeTruthy();
    expect(calls.map((c) => c.cmd)).toEqual(['todoist_key_status']);
  });

  it('removes the key and shows the empty field again', async () => {
    const calls = backend({ saved: true });
    render(ApiKeys, { subFeature: apiKeys });

    await fireEvent.click(await screen.findByRole('button', { name: 'Remove' }));

    expect(await screen.findByLabelText('Todoist API key')).toBeTruthy();
    expect(field().value).toBe('');
    expect(calls.map((c) => c.cmd)).toContain('remove_todoist_key');
    expect(screen.queryByText('Key saved')).toBeNull();
  });

  it('shows the error and stays on the empty field when the keyring fails on save', async () => {
    let failing = false;
    mockIPC((cmd) => {
      if (cmd === 'todoist_key_status') return { saved: false };
      failing = true;
      throw { kind: 'storage', message: 'The system keyring failed: locked' };
    });
    render(ApiKeys, { subFeature: apiKeys });
    await screen.findByLabelText('Todoist API key');

    await fireEvent.input(field(), { target: { value: 'abc' } });
    await fireEvent.click(save());

    expect((await screen.findByRole('alert')).textContent).toContain('The system keyring failed: locked');
    expect(failing).toBe(true);
    expect(screen.queryByText('Key saved')).toBeNull();
    expect(field().value).toBe('');
  });

  it('shows the error when the status cannot be read', async () => {
    backend({ fail: { kind: 'storage', message: 'Could not reach the system keyring' } });
    render(ApiKeys, { subFeature: apiKeys });

    expect((await screen.findByRole('alert')).textContent).toContain('Could not reach the system keyring');
  });

  it('offers a Retry button when the status cannot be read, and shows the field once it can', async () => {
    let failing = true;
    mockIPC((cmd) => {
      if (cmd !== 'todoist_key_status') return undefined;
      if (failing) throw { kind: 'storage', message: 'Could not reach the system keyring' };
      return { saved: false };
    });
    render(ApiKeys, { subFeature: apiKeys });

    await screen.findByRole('alert');
    expect(screen.queryByLabelText('Todoist API key')).toBeNull();

    failing = false;
    await fireEvent.click(screen.getByRole('button', { name: 'Retry' }));

    expect(await screen.findByLabelText('Todoist API key')).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Retry' })).toBeNull();
  });

  it('shows the error when removing fails, and keeps the saved state', async () => {
    mockIPC((cmd) => {
      if (cmd === 'todoist_key_status') return { saved: true };
      throw { kind: 'storage', message: 'Keyring locked' };
    });
    render(ApiKeys, { subFeature: apiKeys });

    await fireEvent.click(await screen.findByRole('button', { name: 'Remove' }));

    expect((await screen.findByRole('alert')).textContent).toContain('Keyring locked');
    expect(screen.getByText('Key saved')).toBeTruthy();
  });

  it('lets Backspace and Escape edit the field without leaving the module', async () => {
    backend();
    render(ApiKeys, { subFeature: apiKeys });
    await screen.findByLabelText('Todoist API key');

    for (const key of ['Backspace', 'Escape']) {
      const event = new KeyboardEvent('keydown', { key, bubbles: true });
      field().dispatchEvent(event);
      expect(keyAction(event)).toBeNull();
    }
  });
});
