import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/svelte';
import WeekNavigator from './WeekNavigator.svelte';

describe('WeekNavigator', () => {
  it('shows the label for the week on screen', () => {
    render(WeekNavigator, { props: { monday: '2026-10-12', today: '2026-10-14', onchange: vi.fn() } });

    expect(screen.getByRole('button', { name: 'This week · W42' })).toBeTruthy();
  });

  it('asks for the week before and the week after', async () => {
    const onchange = vi.fn();
    render(WeekNavigator, { props: { monday: '2026-10-12', today: '2026-10-14', onchange } });

    screen.getByRole('button', { name: 'Previous week' }).click();
    screen.getByRole('button', { name: 'Next week' }).click();

    expect(onchange.mock.calls).toEqual([['2026-10-05'], ['2026-10-19']]);
  });

  it('goes back to this week when the label is pressed', async () => {
    const onchange = vi.fn();
    render(WeekNavigator, { props: { monday: '2026-10-19', today: '2026-10-14', onchange } });

    screen.getByRole('button', { name: '19 to 25 October · W43' }).click();

    expect(onchange.mock.calls).toEqual([['2026-10-12']]);
  });
});