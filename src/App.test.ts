import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/svelte';
import { mockIPC } from '@tauri-apps/api/mocks';
import App from './App.svelte';
import { navigation } from './lib/navigation.svelte';

let calls: string[];

beforeEach(() => {
  // Module state outlives each render, so start every test on the main menu
  // with Time selected.
  navigation.back();
  navigation.select(0);
  calls = [];
  mockIPC((cmd) => {
    calls.push(cmd);
    if (cmd === 'plugin:app|version') return '0.1.0';
    // Opening Time opens Tasks, which lists the Inbox, so it needs a list and not `null`.
    return cmd === 'list_tasks' ? [] : null;
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

const press = (key: string, target: Element | Window = window) => fireEvent.keyDown(target, { key });
// Scoped to the main menu: while a module screen fades out, its pill's active
// button is still in the DOM.
const selected = () =>
  within(screen.getByRole('navigation', { name: 'Main menu' }))
    .getAllByRole('button')
    .find((b) => b.getAttribute('aria-current') === 'true');
const menu = () => screen.queryByRole('navigation', { name: 'Main menu' });
const moduleTitle = () => screen.queryByRole('heading', { level: 1 })?.textContent?.trim();

describe('main menu keyboard', () => {
  it('moves the menu selection with Down and Up', async () => {
    render(App);

    await press('ArrowDown');
    await press('ArrowDown');
    expect(selected()?.textContent?.trim()).toBe('Design');

    await press('ArrowUp');
    expect(selected()?.textContent?.trim()).toBe('Passwords');
  });

  it('closes the app when Enter is pressed on Quit', async () => {
    render(App);

    await press('ArrowUp');
    expect(selected()?.textContent?.trim()).toBe('Quit');

    await press('Enter');
    await vi.waitFor(() => expect(calls).toContain('plugin:app|exit'));
  });
});

describe('opening a module', () => {
  it('opens the selected module with Enter', async () => {
    render(App);

    await press('ArrowDown');
    await press('Enter');
    await vi.waitFor(() => expect(menu()).toBeNull());
    expect(moduleTitle()).toBe('Passwords');
  });

  it('opens a module when its menu item is clicked', async () => {
    render(App);

    await fireEvent.click(screen.getByRole('button', { name: 'Processes' }));
    await vi.waitFor(() => expect(menu()).toBeNull());
    expect(moduleTitle()).toBe('Processes');
  });

  it('shows a back button and the title, with no hero image', async () => {
    render(App);

    await fireEvent.click(screen.getByRole('button', { name: 'Design' }));
    await vi.waitFor(() => expect(menu()).toBeNull());
    expect(screen.getByRole('button', { name: 'Back' })).toBeTruthy();
    expect(moduleTitle()).toBe('Design');
    expect(screen.queryByTestId('hero')).toBeNull();
  });

  it('opens on the first sub-feature, showing its empty state', async () => {
    render(App);

    await fireEvent.click(screen.getByRole('button', { name: 'Design' }));
    expect(await screen.findByRole('heading', { level: 2, name: 'Colour Picker' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Colour Picker' }).getAttribute('aria-current')).toBe('true');
  });

  it('moves through the sub-features with Down and Up', async () => {
    render(App);

    await fireEvent.click(screen.getByRole('button', { name: 'Passwords' }));
    await press('ArrowDown');
    expect(await screen.findByRole('heading', { level: 2, name: 'Generator' })).toBeTruthy();
    await press('ArrowUp');
    await press('ArrowUp');
    expect(await screen.findByRole('heading', { level: 2, name: 'TOTP' })).toBeTruthy();
  });

  it('switches sub-feature when a pill button is clicked', async () => {
    render(App);

    await fireEvent.click(screen.getByRole('button', { name: 'Settings' }));
    await fireEvent.click(await screen.findByRole('button', { name: 'Update' }));
    expect(await screen.findByRole('heading', { level: 2, name: 'Update' })).toBeTruthy();
  });

  it('ignores Up and Down for the menu while a module is open', async () => {
    render(App);

    await press('Enter');
    await press('ArrowDown');
    await press('Escape');
    await vi.waitFor(() => expect(menu()).not.toBeNull());
    expect(selected()?.textContent?.trim()).toBe('Time');
  });
});

describe('keys inside a module', () => {
  it('leaves Enter to the focused control, so buttons in a module still work', async () => {
    render(App);

    await press('Enter');
    await vi.waitFor(() => expect(menu()).toBeNull());
    const back = screen.getByRole('button', { name: 'Back' });
    back.focus();

    const notCancelled = await fireEvent.keyDown(back, { key: 'Enter' });
    expect(notCancelled).toBe(true);
  });
});

describe('going back', () => {
  it.each(['Escape', 'Backspace'])('returns to the menu on %s, with the module selected', async (key) => {
    render(App);

    await fireEvent.click(screen.getByRole('button', { name: 'Databases' }));
    await vi.waitFor(() => expect(menu()).toBeNull());
    await press(key);
    await vi.waitFor(() => expect(menu()).not.toBeNull());
    expect(selected()?.textContent?.trim()).toBe('Databases');
  });

  it('returns to the menu from the back button', async () => {
    render(App);

    await fireEvent.click(screen.getByRole('button', { name: 'Settings' }));
    await fireEvent.click(await screen.findByRole('button', { name: 'Back' }));
    await vi.waitFor(() => expect(menu()).not.toBeNull());
    expect(selected()?.textContent?.trim()).toBe('Settings');
  });

  it.each(['Escape', 'Backspace'])('stays in the module when %s is pressed in a text field', async (key) => {
    render(App);

    await fireEvent.click(screen.getByRole('button', { name: 'Time' }));
    await vi.waitFor(() => expect(menu()).toBeNull());
    const field = document.createElement('input');
    document.body.append(field);
    field.focus();

    await press(key, field);
    expect(menu()).toBeNull();
    expect(moduleTitle()).toBe('Time');
    field.remove();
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

    await press('Enter');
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

    await press('Enter');
    await vi.waitFor(() => expect(menu()).toBeNull());
    expect(durations(animate)).toEqual([]);
  });
});
