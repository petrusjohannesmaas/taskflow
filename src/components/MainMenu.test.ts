import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/svelte';
import { mockIPC } from '@tauri-apps/api/mocks';
import MainMenu from './MainMenu.svelte';
import { navigation } from '../lib/navigation.svelte';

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

const items = () => within(screen.getByRole('navigation', { name: 'Main menu' })).getAllByRole('button');
const item = (name: string) => screen.getByRole('button', { name });

describe('MainMenu', () => {
  it('lists the items in order inside the left panel, each with an icon', () => {
    render(MainMenu);

    expect(items().map((b) => b.textContent?.trim())).toEqual([
      'Tasks',
      'Passwords',
      'Design',
      'Processes',
      'Databases',
      'Settings',
      'Quit',
    ]);
    for (const button of items()) {
      expect(button.querySelector('svg')).not.toBeNull();
    }
  });

  it('shows the wordmark at the top of the panel', () => {
    render(MainMenu);

    const panel = screen.getByRole('navigation', { name: 'Main menu' });
    const wordmark = within(panel).getByRole('img', { name: 'Knipmes' });
    expect(panel.firstElementChild?.contains(wordmark)).toBe(true);
  });

  it('shows the hero image, the version and the key hint', async () => {
    render(MainMenu);

    expect(screen.getByTestId('hero').getAttribute('src')).toMatch(/hero\.webp/);
    expect(await screen.findByText('v0.1.0')).toBeTruthy();
    expect(screen.getByText('↵ Select')).toBeTruthy();
  });

  it('marks Tasks as selected at start, with its icon in the accent colour', () => {
    render(MainMenu);

    expect(item('Tasks').getAttribute('aria-current')).toBe('true');
    expect(item('Tasks').querySelector('svg')?.getAttribute('class')).toContain('text-accent');
    for (const name of ['Passwords', 'Quit']) {
      expect(item(name).hasAttribute('aria-current')).toBe(false);
      expect(item(name).getAttribute('class')).toContain('text-dim');
    }
  });

  it('selects an item when the mouse hovers over it', async () => {
    render(MainMenu);

    await fireEvent.mouseMove(item('Databases'));
    expect(item('Databases').getAttribute('aria-current')).toBe('true');
    expect(item('Tasks').hasAttribute('aria-current')).toBe(false);
  });

  it('closes the app when Quit is clicked', async () => {
    render(MainMenu);

    await fireEvent.click(item('Quit'));
    await vi.waitFor(() => expect(calls).toContain('plugin:app|exit'));
  });

  it('reports a failed quit instead of discarding it', async () => {
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
    mockIPC((cmd) => {
      if (cmd === 'plugin:app|version') return '0.1.0';
      if (cmd === 'plugin:app|exit') throw new Error('exit refused');
      return null;
    });
    render(MainMenu);

    await fireEvent.click(item('Quit'));
    await vi.waitFor(() =>
      expect(errors).toHaveBeenCalledWith('Could not quit', expect.any(Error)),
    );
  });

  it('shows a placeholder when the app version cannot be read', async () => {
    mockIPC((cmd) => {
      if (cmd === 'plugin:app|version') throw new Error('no version');
      return null;
    });
    render(MainMenu);

    await vi.waitFor(() => expect(screen.getByTitle('The app version could not be read')).toBeTruthy());
  });
});
