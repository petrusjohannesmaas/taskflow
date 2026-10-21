import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/svelte';
import { mockIPC } from '@tauri-apps/api/mocks';
import App from './App.svelte';
import { navigation } from './lib/navigation.svelte';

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
const pill = () => screen.queryByRole('navigation', { name: 'Sub-features' });
const pillButtons = () => within(pill()!).getAllByRole('button');
const title = () => screen.queryAllByRole('heading', { level: 1 }).at(-1)?.textContent?.trim();
const activePillButton = () => pillButtons().find((b) => b.getAttribute('aria-current') === 'true');
const settingsOpen = () => screen.queryByTestId('settings-page') !== null;
const settingsButton = () => screen.getByRole('button', { name: 'Settings' });

async function openSettings() {
  await fireEvent.click(settingsButton());
  await vi.waitFor(() => expect(settingsOpen()).toBe(true));
}

describe('the app starts on Tasks', () => {
  it('shows the logo, the Settings button and the Tasks screen', async () => {
    render(App);

    expect(screen.getByTestId('logo')).toBeTruthy();
    expect(settingsButton()).toBeTruthy();
    expect(title()).toBe('Tasks');
    expect(activePillButton()?.getAttribute('aria-label')).toBe('Tasks');
    await vi.waitFor(() => expect(screen.getByTestId('sub-feature')).toBeTruthy());
  });

  it('shows the active sub-feature as the one level-1 heading', async () => {
    render(App);

    for (const name of ['Tasks', 'Routines', 'Tracker', 'Reports']) {
      await fireEvent.click(screen.getByRole('button', { name }));
      await vi.waitFor(() =>
        expect(screen.getAllByRole('heading', { level: 1 }).map((h) => h.textContent?.trim())).toEqual([name]),
      );
    }
  });

  it('shows no main menu, no hero image and no Back button', () => {
    render(App);

    expect(screen.queryByRole('navigation', { name: 'Main menu' })).toBeNull();
    expect(screen.queryByTestId('hero')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Back' })).toBeNull();
  });

  it('puts the Settings button in the tab order as a native button', () => {
    render(App);

    const button = settingsButton();
    expect(button.tagName).toBe('BUTTON');
    expect(button.getAttribute('type')).toBe('button');
    expect(button.tabIndex).toBe(0);
  });
});

describe('the Time pill', () => {
  it('lists only the four Time icons', () => {
    render(App);

    expect(pillButtons().map((b) => b.getAttribute('aria-label'))).toEqual(['Tasks', 'Routines', 'Tracker', 'Reports']);
  });

  it('moves through the four icons with Down, and back with Up', async () => {
    render(App);

    const headings = () => screen.getAllByRole('heading', { level: 1 }).map((h) => h.textContent?.trim());

    for (const name of ['Routines', 'Tracker', 'Reports']) {
      await press('ArrowDown');
      expect(activePillButton()?.getAttribute('aria-label')).toBe(name);
      await vi.waitFor(() => expect(headings()).toEqual([name]));
    }

    await press('ArrowUp');
    expect(activePillButton()?.getAttribute('aria-label')).toBe('Tracker');
    await vi.waitFor(() => expect(headings()).toEqual(['Tracker']));
  });

  it('wraps from Reports to Tasks and from Tasks to Reports', async () => {
    render(App);

    await press('ArrowDown');
    await press('ArrowDown');
    await press('ArrowDown');
    await press('ArrowDown');
    expect(activePillButton()?.getAttribute('aria-label')).toBe('Tasks');

    await press('ArrowUp');
    expect(activePillButton()?.getAttribute('aria-label')).toBe('Reports');
  });

  it('switches screen when a pill button is clicked', async () => {
    render(App);

    await fireEvent.click(screen.getByRole('button', { name: 'Tracker' }));
    await vi.waitFor(() => expect(activePillButton()?.getAttribute('aria-label')).toBe('Tracker'));
  });
});

describe('Settings', () => {
  it('opens from the header button', async () => {
    render(App);

    await openSettings();

    expect(title()).toBe('Settings');
    await vi.waitFor(() => expect(pill()).toBeNull());
    expect(screen.getByTestId('logo')).toBeTruthy();
  });

  it('is one page with a subheading for each setting', async () => {
    render(App);

    await openSettings();

    for (const name of ['Theme', 'Accent colour', 'Todoist API key', 'Update']) {
      expect(screen.getByRole('heading', { level: 3, name })).toBeTruthy();
    }
    expect(screen.queryByRole('heading', { name: 'Appearance' })).toBeNull();
    expect(screen.queryByRole('heading', { name: 'API Keys' })).toBeNull();
  });

  it('puts Back in the header', async () => {
    render(App);

    await openSettings();

    expect(screen.getByRole('button', { name: 'Back' })).toBeTruthy();
    await vi.waitFor(() => expect(screen.queryByRole('button', { name: 'Settings' })).toBeNull());
  });

  it('returns to the Time screen the user left from Back', async () => {
    render(App);

    await fireEvent.click(screen.getByRole('button', { name: 'Tracker' }));
    await openSettings();
    await fireEvent.click(screen.getByRole('button', { name: 'Back' }));

    await vi.waitFor(() => expect(title()).toBe('Tracker'));
    expect(activePillButton()?.getAttribute('aria-label')).toBe('Tracker');
  });

  it.each(['Escape', 'Backspace'])('returns to the Time screen on %s', async (key) => {
    render(App);

    await fireEvent.click(screen.getByRole('button', { name: 'Tracker' }));
    await openSettings();
    await press(key);

    await vi.waitFor(() => expect(title()).toBe('Tracker'));
    expect(activePillButton()?.getAttribute('aria-label')).toBe('Tracker');
  });

  it('does nothing on Up and Down', async () => {
    render(App);

    await fireEvent.click(screen.getByRole('button', { name: 'Tracker' }));
    await openSettings();
    await press('ArrowDown');
    await press('ArrowUp');

    expect(settingsOpen()).toBe(true);
    expect(title()).toBe('Settings');

    await fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    await vi.waitFor(() => expect(title()).toBe('Tracker'));
    expect(activePillButton()?.getAttribute('aria-label')).toBe('Tracker');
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

    await fireEvent.click(screen.getByRole('button', { name: 'Tracker' }));
    const notCancelled = await press(key);

    expect(notCancelled).toBe(true);
    expect(title()).toBe('Tracker');
    expect(activePillButton()?.getAttribute('aria-label')).toBe('Tracker');
    expect(screen.queryByRole('button', { name: 'Back' })).toBeNull();
  });

  it('leaves Enter to the focused control, so it reaches Settings', async () => {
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
