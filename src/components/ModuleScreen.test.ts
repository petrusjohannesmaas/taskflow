import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/svelte';
import ListTodo from '@lucide/svelte/icons/list-todo';
import ModuleScreen from '../test/ModuleScreenHarness.svelte';
import type { ModuleInfo } from '../modules/types';

function moduleThatFailsToLoad(): ModuleInfo {
  return {
    id: 'time',
    title: 'Time',
    icon: ListTodo,
    subFeatures: [
      {
        id: 'tasks',
        name: 'Tasks',
        icon: ListTodo,
        load: () => Promise.reject(new Error('chunk missing')),
      },
    ],
  };
}

describe('ModuleScreen', () => {
  it('says so when a sub-feature fails to load', async () => {
    render(ModuleScreen, {
      props: { module: moduleThatFailsToLoad(), active: 0, onselect: vi.fn(), onsettings: vi.fn() },
    });

    await waitFor(() => expect(screen.getByText(/Tasks could not be loaded:/)).toBeTruthy());
  });

  it('shows the logo and the Settings button, and no Back button', () => {
    render(ModuleScreen, { module: moduleThatFailsToLoad(), active: 0, onselect: vi.fn(), onsettings: vi.fn() });

    expect(screen.getByTestId('logo')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Settings' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Back' })).toBeNull();
  });

  it('has one level-1 heading, the active sub-feature, and none named Time', () => {
    render(ModuleScreen, { module: moduleThatFailsToLoad(), active: 0, onselect: vi.fn(), onsettings: vi.fn() });

    expect(screen.getAllByRole('heading', { level: 1 }).map((h) => h.textContent?.trim())).toEqual(['Tasks']);
    expect(screen.queryByRole('heading', { name: 'Time' })).toBeNull();
  });

  it('reports a click on Settings', async () => {
    const onsettings = vi.fn();
    render(ModuleScreen, { module: moduleThatFailsToLoad(), active: 0, onselect: vi.fn(), onsettings });

    await fireEvent.click(screen.getByRole('button', { name: 'Settings' }));
    expect(onsettings).toHaveBeenCalled();
  });
});
