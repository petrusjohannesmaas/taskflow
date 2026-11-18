import { beforeEach, describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/svelte';
import { mockIPC } from '@tauri-apps/api/mocks';
import { navigation } from '../../lib/navigation.svelte';
import SettingsPage from './SettingsPage.svelte';

beforeEach(() => {
  navigation.settingsSection = 'appearance';
  mockIPC((cmd) => {
    if (cmd === 'todoist_key_status') return { saved: false };
    return null;
  });
});

const tab = (id: string) => screen.getByTestId(`settings-tab-${id}`);

describe('SettingsPage', () => {
  it('shows one level-1 heading, Settings, and the five tabs with API key as its own', () => {
    render(SettingsPage);

    expect(screen.getAllByRole('heading', { level: 1 }).map((h) => h.textContent?.trim())).toEqual(['Settings']);
    expect(
      Array.from(screen.getByRole('navigation', { name: 'Settings sections' }).querySelectorAll('button'), (b) =>
        b.textContent?.trim(),
      ),
    ).toEqual(['Appearance', 'API key', 'Info', 'Profile', 'Data']);
  });

  it('opens on Appearance, with the theme and accent', () => {
    render(SettingsPage);

    for (const name of ['Theme', 'Accent colour']) {
      expect(screen.getByRole('heading', { level: 3, name })).toBeTruthy();
    }
  });

  it('keeps the Todoist key under API key', async () => {
    render(SettingsPage);

    await fireEvent.click(tab('unique'));
    expect(screen.getByRole('heading', { level: 3, name: 'Todoist API key' })).toBeTruthy();
  });

  it('shows the logo credit and the Update placeholder under Info', async () => {
    render(SettingsPage);

    await fireEvent.click(tab('info'));
    expect(screen.getByTestId('logo-attribution').textContent).toContain('Flaticon');
    expect(screen.getByText('Updates are not part of this build yet.')).toBeTruthy();
  });

  it('opens on the section navigation asks for', () => {
    navigation.settingsSection = 'profile';
    render(SettingsPage);

    expect(tab('profile').getAttribute('aria-current')).toBe('page');
  });
});
