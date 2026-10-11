import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/svelte';
import RoutineWindow from './RoutineWindow.svelte';
import type { RoutineItem, RoutineWindow as Window } from './api';

const pray: RoutineItem = { id: 1, title: 'Pray', state: 'open' };
const read: RoutineItem = { id: 2, title: 'Read', state: 'ticked' };
const eat: RoutineItem = { id: 3, title: 'Eat', state: 'crossed' };

function show(items: RoutineItem[]) {
  const window: Window = { key: 'morning_routine', name: 'Morning routine', items };
  const onstate = vi.fn();
  render(RoutineWindow, { window, onstate });
  return onstate;
}

const tick = (title: string) => screen.getByRole('button', { name: `Tick ${title}` });
const cross = (title: string) => screen.getByRole('button', { name: `Cross out ${title}` });

describe('RoutineWindow', () => {
  it('names the window and lists its items in order', () => {
    show([pray, read]);

    const region = within(screen.getByRole('region', { name: 'Morning routine' }));
    expect(region.getAllByRole('listitem').map((li) => li.textContent?.trim())).toEqual([
      expect.stringContaining('Pray'),
      expect.stringContaining('Read'),
    ]);
  });

  it('shows an item as open, ticked or crossed out with its two buttons', () => {
    show([pray, read, eat]);

    expect([tick('Pray'), cross('Pray')].map((b) => b.getAttribute('aria-pressed'))).toEqual(['false', 'false']);
    expect([tick('Read'), cross('Read')].map((b) => b.getAttribute('aria-pressed'))).toEqual(['true', 'false']);
    expect([tick('Eat'), cross('Eat')].map((b) => b.getAttribute('aria-pressed'))).toEqual(['false', 'true']);
  });

  it('strikes through the title of a crossed-out item only', () => {
    show([pray, read, eat]);

    expect(screen.getByText('Eat').className).toContain('line-through');
    expect(screen.getByText('Pray').className).not.toContain('line-through');
    expect(screen.getByText('Read').className).not.toContain('line-through');
  });

  it('asks to tick or cross out an open item', async () => {
    const onstate = show([pray]);

    await fireEvent.click(tick('Pray'));
    await fireEvent.click(cross('Pray'));

    expect(onstate.mock.calls).toEqual([
      [pray, 'ticked'],
      [pray, 'crossed'],
    ]);
  });

  it('asks to set an item open when its active button is pressed again', async () => {
    const onstate = show([read, eat]);

    await fireEvent.click(tick('Read'));
    await fireEvent.click(cross('Eat'));

    expect(onstate.mock.calls).toEqual([
      [read, 'open'],
      [eat, 'open'],
    ]);
  });

  it('switches a ticked item straight to crossed out', async () => {
    const onstate = show([read]);

    await fireEvent.click(cross('Read'));

    expect(onstate).toHaveBeenCalledWith(read, 'crossed');
  });

  it('has no control for the window itself', () => {
    show([pray]);

    const region = within(screen.getByRole('region', { name: 'Morning routine' }));
    expect(region.getAllByRole('button').map((b) => b.getAttribute('aria-label'))).toEqual(['Tick Pray', 'Cross out Pray']);
  });

  it('disables the buttons while a change is saving', () => {
    const window: Window = { key: 'evening', name: 'Evening', items: [pray] };
    render(RoutineWindow, { window, onstate: vi.fn(), busy: true });

    expect((tick('Pray') as HTMLButtonElement).disabled).toBe(true);
    expect((cross('Pray') as HTMLButtonElement).disabled).toBe(true);
  });
});
