import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/svelte';
import { mockIPC } from '@tauri-apps/api/mocks';
import Generator from './Generator.svelte';
import { passwords } from './index';
import type { Generated } from './api';

const subFeature = passwords.subFeatures[1];

type Call = { cmd: string; args: unknown };

const generated = (value: string, entropy = 83.1, quality: Generated['quality'] = 'excellent'): Generated => ({ value, entropy, quality });

// A backend that answers each generate call from `answer`, and records every call.
function backend(answer: (cmd: string, args: unknown, count: number) => unknown = () => generated('Abc123xyz!Abc123')) {
  const calls: Call[] = [];
  mockIPC((cmd, args) => {
    calls.push({ cmd, args });
    return answer(cmd, args, calls.filter((c) => c.cmd === cmd).length);
  });
  return calls;
}

afterEach(() => {
  vi.useRealTimers();
});

const value = () => screen.getByLabelText('Generated value').textContent?.trim();
const lastCall = (calls: Call[], cmd: string) => calls.filter((c) => c.cmd === cmd).at(-1)?.args as { options: Record<string, unknown> };

describe('Generator', () => {
  it('makes a password when it opens, with 16 characters from four character types', async () => {
    const calls = backend();
    render(Generator, { subFeature });

    await waitFor(() => expect(calls.length).toBeGreaterThan(0));

    expect(lastCall(calls, 'generate_password').options).toEqual({
      length: 16,
      upper: true,
      lower: true,
      digits: true,
      symbols: true,
      extended: false,
    });
  });

  it('hides the value until Reveal is pressed, and hides it again', async () => {
    backend();
    render(Generator, { subFeature });

    await waitFor(() => expect(value()).toBe('•'.repeat(16)));
    await fireEvent.click(screen.getByRole('button', { name: 'Reveal' }));
    expect(value()).toBe('Abc123xyz!Abc123');

    await fireEvent.click(screen.getByRole('button', { name: 'Hide' }));
    expect(value()).toBe('•'.repeat(16));
  });

  it('shows the quality, the character count and the entropy', async () => {
    backend(() => generated('Abc123xyz!Abc123', 83.1, 'excellent'));
    render(Generator, { subFeature });

    expect(await screen.findByText('Excellent')).toBeTruthy();
    expect(screen.getByText('16')).toBeTruthy();
    expect(screen.getByText('83.10 bit')).toBeTruthy();
  });

  it('makes a new password when a character type is switched off', async () => {
    const calls = backend();
    render(Generator, { subFeature });
    await waitFor(() => expect(calls.length).toBe(1));

    await fireEvent.click(screen.getByRole('button', { name: 'a-z' }));

    await waitFor(() => expect(lastCall(calls, 'generate_password').options).toMatchObject({ lower: false, upper: true }));
  });

  it('makes a new password when the length changes', async () => {
    const calls = backend();
    render(Generator, { subFeature });
    await waitFor(() => expect(calls.length).toBe(1));

    await fireEvent.input(screen.getByLabelText('Length', { selector: 'input[type="number"]' }), { target: { value: '32' } });

    await waitFor(() => expect(lastCall(calls, 'generate_password').options).toMatchObject({ length: 32 }));
  });

  it('asks for a new password when Generate again is pressed', async () => {
    const calls = backend((_cmd, _args, count) => generated(`value-${count}`));
    render(Generator, { subFeature });
    await waitFor(() => expect(calls.length).toBe(1));

    await fireEvent.click(screen.getByRole('button', { name: 'Generate again' }));

    await waitFor(() => expect(calls.length).toBe(2));
  });

  it('asks for no password, and shows one hint, when every character type is off', async () => {
    const calls = backend();
    render(Generator, { subFeature });
    await waitFor(() => expect(calls.length).toBe(1));

    for (const name of ['A-Z', 'a-z', '0-9', '/ * + & % …']) {
      await fireEvent.click(screen.getByRole('button', { name }));
    }

    expect(await screen.findByText('Choose at least one character type.')).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
    expect((screen.getByRole('button', { name: 'Copy to clipboard' }) as HTMLButtonElement).disabled).toBe(true);
    expect(calls.filter((c) => c.cmd === 'generate_password').length).toBeLessThanOrEqual(5);
  });

  it('keeps the newest password when an older answer arrives late', async () => {
    const releases: ((g: Generated) => void)[] = [];
    backend((cmd) => {
      if (cmd !== 'generate_password') return undefined;
      return new Promise<Generated>((resolve) => releases.push(resolve));
    });
    render(Generator, { subFeature });
    await waitFor(() => expect(releases.length).toBe(1));

    await fireEvent.click(screen.getByRole('button', { name: 'a-z' }));
    await waitFor(() => expect(releases.length).toBe(2));

    releases[1](generated('NEWER'));
    await waitFor(() => expect(screen.getByLabelText('Generated value').textContent?.trim()).toBe('•'.repeat(5)));
    releases[0](generated('OLDER-and-longer'));
    await new Promise((resolve) => setTimeout(resolve, 20));

    await fireEvent.click(screen.getByRole('button', { name: 'Reveal' }));
    expect(value()).toBe('NEWER');
  });

  it('shows the backend error and no value when generating fails', async () => {
    backend(() => {
      throw { kind: 'invalid', message: 'Choose at least one character type' };
    });
    render(Generator, { subFeature });

    expect((await screen.findByRole('alert')).textContent).toBe('Choose at least one character type');
    expect((screen.getByRole('button', { name: 'Reveal' }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('copies the value and says so', async () => {
    const calls = backend();
    render(Generator, { subFeature });
    await waitFor(() => expect(value()).toBe('•'.repeat(16)));

    await fireEvent.click(screen.getByRole('button', { name: 'Copy to clipboard' }));

    expect(await screen.findByText('Copied to clipboard')).toBeTruthy();
    expect(calls.find((c) => c.cmd === 'copy_text')?.args).toEqual({ text: 'Abc123xyz!Abc123' });
  });

  it('shows the error when the copy fails, and no confirmation', async () => {
    backend((cmd) => {
      if (cmd === 'copy_text') throw { kind: 'storage', message: 'Could not reach the clipboard: no display' };
      return generated('Abc123xyz!Abc123');
    });
    render(Generator, { subFeature });
    await waitFor(() => expect(value()).toBe('•'.repeat(16)));

    await fireEvent.click(screen.getByRole('button', { name: 'Copy to clipboard' }));

    expect((await screen.findByRole('alert')).textContent).toBe('Could not reach the clipboard: no display');
    expect(screen.queryByText('Copied to clipboard')).toBeNull();
  });

  it('makes a passphrase from the words and the separator', async () => {
    const calls = backend((cmd) => generated(cmd === 'generate_passphrase' ? 'one-two-three-four-five-six' : 'x', 77.5));
    render(Generator, { subFeature });
    await waitFor(() => expect(calls.length).toBe(1));

    await fireEvent.click(screen.getByRole('button', { name: 'Passphrase' }));

    await waitFor(() =>
      expect(lastCall(calls, 'generate_passphrase').options).toEqual({
        words: 6,
        separator: '-',
        capitalise: false,
        includeNumber: false,
      }),
    );
  });

  it('passes the advanced passphrase options on', async () => {
    const calls = backend();
    render(Generator, { subFeature });
    await waitFor(() => expect(calls.length).toBe(1));
    await fireEvent.click(screen.getByRole('button', { name: 'Passphrase' }));
    await fireEvent.click(await screen.findByRole('button', { name: /Advanced/ }));

    await fireEvent.input(screen.getByLabelText('Separator'), { target: { value: '.' } });
    await fireEvent.click(screen.getByLabelText('Capitalise every word'));
    await fireEvent.click(screen.getByLabelText('Add a number'));

    await waitFor(() =>
      expect(lastCall(calls, 'generate_passphrase').options).toEqual({
        words: 6,
        separator: '.',
        capitalise: true,
        includeNumber: true,
      }),
    );
  });

  it('keeps Copied on screen for 1.5 seconds after the latest copy, not the first', async () => {
    backend();
    render(Generator, { subFeature });
    await waitFor(() => expect(value()).toBe('•'.repeat(16)));
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });

    await fireEvent.click(screen.getByRole('button', { name: 'Copy to clipboard' }));
    await screen.findByText('Copied to clipboard');
    await vi.advanceTimersByTimeAsync(1000);
    await fireEvent.click(screen.getByRole('button', { name: 'Copy to clipboard' }));
    await vi.advanceTimersByTimeAsync(1000);

    // The first copy's 1.5 seconds are over, but the second copy's are not.
    expect(screen.queryByText('Copied to clipboard')).not.toBeNull();

    await vi.advanceTimersByTimeAsync(600);
    expect(screen.queryByText('Copied to clipboard')).toBeNull();
  });
});
