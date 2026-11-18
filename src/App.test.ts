import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/svelte';
import { mockIPC } from '@tauri-apps/api/mocks';
import { fakeStore } from './test/fake-store';
import App from './App.svelte';
import { navigation } from './lib/navigation.svelte';
import { settings } from './lib/settings.svelte';

beforeEach(() => {
  // Module state outlives each render, so start every test on Tasks.
  navigation.back();
  navigation.selectSubFeature(0);
  mockIPC((cmd) => {
    // Opening Tasks lists the Inbox, so it needs a list and not `null`.
    if (cmd === 'list_tasks') return [];
    if (cmd === 'todoist_key_status') return { saved: false };
    return null;
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

const press = (key: string, target: Element | Window = window) => fireEvent.keyDown(target, { key });
const sidebarLabels = () =>
  Array.from(screen.getByTestId('sidebar').querySelectorAll('button'), (b) => b.getAttribute('aria-label'));
const title = () => screen.queryAllByRole('heading', { level: 1 }).at(-1)?.textContent?.trim();
const currentPage = () => screen.getByTestId('sidebar').querySelector('[aria-current="page"]')?.getAttribute('aria-label');
const settingsOpen = () => screen.queryByTestId('settings-page') !== null;
const settingsButton = () => screen.getByTestId('sidebar-settings');

async function openSettings() {
  await fireEvent.click(settingsButton());
  await vi.waitFor(() => expect(settingsOpen()).toBe(true));
}

describe('the app starts on Home, which is Tasks', () => {
  it('shows the logo, the sidebar and the Home header', async () => {
    render(App);

    expect(screen.getByRole('img', { name: 'Taskflow' })).toBeTruthy();
    expect(title()).toBe('Home');
    expect(currentPage()).toBe('Home');
    expect(screen.getByTestId('add-task')).toBeTruthy();
    await vi.waitFor(() => expect(screen.getByTestId('sub-feature').dataset.subFeature).toBe('tasks'));
  });

  it('lists Home, Routines, Tracker, Reports, Settings and a disabled Log out', () => {
    render(App);

    expect(sidebarLabels()).toEqual(['Home', 'Routines', 'Tracker', 'Reports', 'Settings', 'Log out']);
    expect(screen.getByTestId('sidebar-logout').getAttribute('aria-disabled')).toBe('true');
  });

  it('shows the open screen as the one level-1 heading', async () => {
    render(App);

    for (const [id, name] of [
      ['routines', 'Routines'],
      ['tracker', 'Tracker'],
      ['reports', 'Reports'],
      ['tasks', 'Home'],
    ]) {
      await fireEvent.click(screen.getByTestId(`sidebar-${id}`));
      await vi.waitFor(() =>
        expect(screen.getAllByRole('heading', { level: 1 }).map((h) => h.textContent?.trim())).toEqual([name]),
      );
    }
  });

  it('toggles the theme from the Home header', async () => {
    render(App);

    vi.spyOn(console, 'error').mockImplementation(() => {});
    const before = settings.theme;
    await fireEvent.click(screen.getByTestId('theme-toggle'));
    expect(settings.theme).not.toBe(before);
    expect(document.documentElement.dataset.theme).toBe(settings.theme);
    await fireEvent.click(screen.getByTestId('theme-toggle'));
    expect(settings.theme).toBe(before);
  });
});

describe('the arrow keys', () => {
  it('move through the four screens with Down, and back with Up', async () => {
    render(App);

    await press('ArrowDown');
    expect(currentPage()).toBe('Routines');
    await press('ArrowDown');
    await press('ArrowDown');
    expect(currentPage()).toBe('Reports');
    await press('ArrowUp');
    expect(currentPage()).toBe('Tracker');
  });

  it('wrap from Reports to Home and from Home to Reports', async () => {
    render(App);

    await press('ArrowUp');
    expect(currentPage()).toBe('Reports');
    await press('ArrowDown');
    expect(currentPage()).toBe('Home');
  });
});

describe('Settings', () => {
  it('opens from the sidebar on Appearance', async () => {
    render(App);

    await openSettings();

    expect(title()).toBe('Settings');
    expect(currentPage()).toBe('Settings');
    expect(screen.getByTestId('settings-tab-appearance').getAttribute('aria-current')).toBe('page');
  });

  it('opens on Profile from the profile menu', async () => {
    render(App);

    await fireEvent.click(screen.getByTestId('profile-menu'));
    await fireEvent.click(await screen.findByTestId('profile-edit'));

    await vi.waitFor(() => expect(settingsOpen()).toBe(true));
    expect(screen.getByTestId('settings-tab-profile').getAttribute('aria-current')).toBe('page');
  });

  it.each(['Escape', 'Backspace'])('returns to the Time screen the user left on %s', async (key) => {
    render(App);

    await fireEvent.click(screen.getByTestId('sidebar-tracker'));
    await openSettings();
    await press(key);

    await vi.waitFor(() => expect(title()).toBe('Tracker'));
    expect(currentPage()).toBe('Tracker');
  });

  it('does nothing on Up and Down', async () => {
    render(App);

    await openSettings();
    await press('ArrowDown');
    await press('ArrowUp');

    expect(settingsOpen()).toBe(true);
    expect(title()).toBe('Settings');
  });
});

describe('the add-task dialog', () => {
  it('+ opens the add-task dialog on Home', async () => {
    render(App);

    await fireEvent.click(screen.getByTestId('add-task'));

    expect(await screen.findByLabelText('Title')).toBeTruthy();
    expect(currentPage()).toBe('Home');
  });

  it('Up and Down stay on Home while the dialog is open', async () => {
    render(App);
    await fireEvent.click(screen.getByTestId('add-task'));
    const field = await screen.findByLabelText('Title');

    await press('ArrowDown', field);

    expect(currentPage()).toBe('Home');
    expect(screen.getByLabelText('Title')).toBeTruthy();
  });
});

describe('keys inside a field', () => {
  it.each(['Escape', 'Backspace'])('stays in Settings when %s is pressed in a text field', async (key) => {
    render(App);

    await openSettings();
    const field = document.createElement('input');
    document.body.append(field);
    field.focus();

    await press(key, field);
    expect(settingsOpen()).toBe(true);
    expect(title()).toBe('Settings');
    field.remove();
  });
});

describe('keys on a Time screen', () => {
  it.each(['Escape', 'Backspace'])('does nothing on %s outside a field', async (key) => {
    render(App);

    await fireEvent.click(screen.getByTestId('sidebar-tracker'));
    const notCancelled = await press(key);

    expect(notCancelled).toBe(true);
    expect(title()).toBe('Tracker');
  });

  it('leaves Enter to the focused control', async () => {
    render(App);

    const notCancelled = await press('Enter', settingsButton());
    expect(notCancelled).toBe(true);
    expect(settingsOpen()).toBe(false);
  });
});

describe('there is no Quit control', () => {
  it('offers nothing to quit the app', () => {
    render(App);

    for (const button of screen.getAllByRole('button')) {
      expect(button.textContent?.trim()).not.toBe('Quit');
      expect(button.getAttribute('aria-label')).not.toBe('Quit');
    }
  });
});

describe('screen transitions', () => {
  // Svelte starts each transition with a zero-length animation for the delay,
  // then runs the real one, so only non-zero durations are transitions.
  const durations = (spy: { mock: { calls: unknown[][] } }) =>
    spy.mock.calls.map((call) => (call[1] as KeyframeAnimationOptions).duration).filter(Boolean);

  it('fade and slide for 150 ms', async () => {
    const animate = vi.spyOn(Element.prototype, 'animate');
    render(App);

    await openSettings();
    await vi.waitFor(() => expect(durations(animate).length).toBeGreaterThan(0));
    expect(new Set(durations(animate))).toEqual(new Set([150]));
  });

  it('switch with no animation when the system asks for reduced motion', async () => {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: query.includes('prefers-reduced-motion'),
      media: query,
      addEventListener: () => {},
      removeEventListener: () => {},
    }));
    const animate = vi.spyOn(Element.prototype, 'animate');
    render(App);

    await openSettings();
    expect(durations(animate)).toEqual([]);
  });
});

describe('the profile menu', () => {
  it('shows the saved profile', async () => {
    fakeStore({ profile: { name: 'Sam', subtitle: 'Writer', photo: true } }, (cmd) => {
      if (cmd === 'list_tasks') return [];
      if (cmd === 'todoist_key_status') return { saved: false };
      if (cmd === 'read_profile_thumb') return 'dGh1bWI=';
      return null;
    });
    await settings.load();
    render(App);

    await fireEvent.click(screen.getByTestId('profile-menu'));

    const card = await screen.findByTestId('profile-card');
    expect(within(card).getByTestId('profile-name').textContent).toBe('Sam');
    expect(within(card).getByTestId('profile-subtitle').textContent).toBe('Writer');
    expect(within(card).getByTestId('profile-photo').getAttribute('src')).toBe('data:image/jpeg;base64,dGh1bWI=');
  });
});
