import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/svelte';
import { mockIPC } from '@tauri-apps/api/mocks';
import SettingsPage from './SettingsPage.svelte';

beforeEach(() => {
  mockIPC((cmd) => {
    if (cmd === 'todoist_key_status') return { saved: false };
    return null;
  });
});

describe('SettingsPage', () => {
  it('shows one page headed Settings, with no pill', () => {
    render(SettingsPage, { onback: vi.fn() });

    expect(screen.getByRole('heading', { level: 1 }).textContent?.trim()).toBe('Settings');
    expect(screen.queryByRole('navigation', { name: 'Sub-features' })).toBeNull();
  });

  it('gives each setting a small subheading', () => {
    render(SettingsPage, { onback: vi.fn() });

    for (const name of ['Theme', 'Accent colour', 'Todoist API key', 'Update']) {
      expect(screen.getByRole('heading', { level: 3, name })).toBeTruthy();
    }
  });

  it('keeps the logo in the header and Back in the top right', async () => {
    const onback = vi.fn();
    render(SettingsPage, { onback });

    expect(screen.getByTestId('logo')).toBeTruthy();
    await fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(onback).toHaveBeenCalled();
  });

  it('shows an empty Update placeholder', () => {
    render(SettingsPage, { onback: vi.fn() });

    expect(screen.getByText('Updates are not part of this build yet.')).toBeTruthy();
  });
});
