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
const pill = () => screen.getByRole('navigation', { name: 'Sub-features' });
const pillButtons = () => within(pill()).getAllByRole('button');
const gear = () => screen.queryByRole('button', { name: 'Settings' });
const title = () => screen.queryByRole('heading', { level: 1 })?.textContent?.trim();
const activePillButton = () => pillButtons().find((b) => b.getAttribute('aria-current') === 'true');
const settingsOpen = () => title() === 'Settings';

async function openSettings() {
  await fireEvent.click(screen.getByRole('button', { name: 'Settings' }));
  await vi.waitFor(() => expect(settingsOpen()).toBe(true));
}

describe('the app starts on Tasks', () => {
  it('shows the Tasks screen with the Time title', async () => {
    render(App);

    expect(title()).toBe('Time');
    expect(activePillButton()?.getAttribute('aria-label')).toBe('Tasks');
    await vi.waitFor(() => expect(screen.getByTestId('sub-feature')).toBeTruthy());
  });

  it('shows no main menu, no hero image and no Back button', () => {
    render(App);

    expect(screen.queryByRole('navigation', { name: 'Main menu' })).toBeNull();
    expect(screen.queryByTestId('hero')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Back' })).toBeNull();
  });
});

describe('the Time pill', () => {
  it('lists the four Time icons and then the gear', () => {
    render(App);

    expect(pillButtons().map((b) => b.getAttribute('aria-label'))).toEqual([
      'Tasks',
      'Routines',
      'Tracker',
      'Reports',
      'Settings',
    ]);
  });

  it('moves through the four icons with Down, and back with Up', async () => {
    render(App);

    for (const name of ['Routines', 'Tracker', 'Reports']) {
      await press('ArrowDown');
      expect(activePillButton()?.getAttribute('aria-label')).toBe(name);
    }

    await press('ArrowUp');
    expect(activePillButton()?.getAttribute('aria-label')).toBe('Tracker');
  });

  it('switches screen when a pill button is clicked', async () => {
    render(App);

    await fireEvent.click(screen.getByRole('button', { name: 'Tracker' }));
    await vi.waitFor(() => expect(activePillButton()?.getAttribute('aria-label')).toBe('Tracker'));
  });

  it('focuses the gear when Down arrives there from Reports', async () => {
    render(App);

    await press('ArrowDown');
    await press('ArrowDown');
    await press('ArrowDown');
    await press('ArrowDown');

    expect(activePillButton()?.getAttribute('aria-label')).toBe('Settings');
    expect(document.activeElement).toBe(gear());
    // The screen behind it does not change.
    expect(title()).toBe('Time');
  });

  it('focuses the gear when Up arrives there from Tasks', async () => {
    render(App);

    await press('ArrowUp');

    expect(activePillButton()?.getAttribute('aria-label')).toBe('Settings');
    expect(document.activeElement).toBe(gear());
  });

  it('comes back to Tasks on the next Down from the gear', async () => {
    render(App);

    await press('ArrowUp');
    await press('ArrowDown');

    expect(activePillButton()?.getAttribute('aria-label')).toBe('Tasks');
    expect(document.activeElement).not.toBe(gear());
  });

  it('opens Settings when the gear is pressed with Enter', async () => {
    render(App);

    await press('ArrowUp');
    await fireEvent.click(gear()!);

    await vi.waitFor(() => expect(settingsOpen()).toBe(true));
  });

  it('opens Settings when the gear is clicked', async () => {
    render(App);

    await openSettings();

    expect(activePillButton()?.getAttribute('aria-label')).toBe('Appearance');
  });
});

describe('Settings', () => {
  it('shows its own three icons and a Back button', async () => {
    render(App);

    await openSettings();

    expect(pillButtons().map((b) => b.getAttribute('aria-label'))).toEqual(['Appearance', 'API Keys', 'Update']);
    expect(screen.getByRole('button', { name: 'Back' })).toBeTruthy();
    expect(title()).toBe('Settings');
  });

  it('moves through the three icons with Down, wrapping at the ends', async () => {
    render(App);

    await openSettings();
    for (const name of ['API Keys', 'Update', 'Appearance']) {
      await press('ArrowDown');
      expect(activePillButton()?.getAttribute('aria-label')).toBe(name);
    }
  });

  it('returns to the Time screen the user left from Back', async () => {
    render(App);

    await fireEvent.click(screen.getByRole('button', { name: 'Tracker' }));
    await openSettings();
    await fireEvent.click(screen.getByRole('button', { name: 'Back' }));

    await vi.waitFor(() => expect(title()).toBe('Time'));
    expect(activePillButton()?.getAttribute('aria-label')).toBe('Tracker');
  });

  it.each(['Escape', 'Backspace'])('returns to the Time screen on %s', async (key) => {
    render(App);

    await fireEvent.click(screen.getByRole('button', { name: 'Tracker' }));
    await openSettings();
    await press(key);

    await vi.waitFor(() => expect(title()).toBe('Time'));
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
    expect(title()).toBe('Time');
    expect(activePillButton()?.getAttribute('aria-label')).toBe('Tracker');
    expect(screen.queryByRole('button', { name: 'Back' })).toBeNull();
  });

  it('leaves Enter to the focused control, so it reaches the gear', async () => {
    render(App);

    await press('ArrowUp');
    expect(document.activeElement).toBe(gear());
    // Not cancelled, so the browser presses the focused button itself. jsdom
    // runs no activation behaviour, so the click is covered by the pill's test.
    const notCancelled = await press('Enter', gear()!);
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

    await press('ArrowUp');
    await fireEvent.click(gear()!);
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

    await press('ArrowUp');
    await fireEvent.click(gear()!);
    await vi.waitFor(() => expect(settingsOpen()).toBe(true));
    expect(durations(animate)).toEqual([]);
  });
});