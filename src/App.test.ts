import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/svelte';
import { mockIPC } from '@tauri-apps/api/mocks';
import App from './App.svelte';
import { navigation } from './lib/navigation.svelte';

let calls: string[];

beforeEach(() => {
  // Module state outlives each render, so start every test on Tasks.
  navigation.select(0);
  calls = [];
  mockIPC((cmd) => {
    calls.push(cmd);
    return cmd === 'plugin:app|version' ? '0.1.0' : null;
  });
});

const selected = () => screen.getAllByRole('button').find((b) => b.getAttribute('aria-current') === 'true');

describe('App keyboard', () => {
  it('moves the menu selection with Down and Up', async () => {
    render(App);

    await fireEvent.keyDown(window, { key: 'ArrowDown' });
    await fireEvent.keyDown(window, { key: 'ArrowDown' });
    expect(selected()?.textContent?.trim()).toBe('Design');

    await fireEvent.keyDown(window, { key: 'ArrowUp' });
    expect(selected()?.textContent?.trim()).toBe('Passwords');
  });

  it('closes the app when Enter is pressed on Quit', async () => {
    render(App);

    await fireEvent.keyDown(window, { key: 'ArrowUp' });
    expect(selected()?.textContent?.trim()).toBe('Quit');

    await fireEvent.keyDown(window, { key: 'Enter' });
    await vi.waitFor(() => expect(calls).toContain('plugin:app|exit'));
  });
});
