import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/svelte';
import ListTodo from '@lucide/svelte/icons/list-todo';
import ModuleScreen from './ModuleScreen.svelte';
import type { ModuleInfo } from '../modules/types';

function moduleThatFailsToLoad(): ModuleInfo {
  return {
    id: 'tasks',
    title: 'Tasks',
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
      props: { module: moduleThatFailsToLoad(), active: 0, onselect: vi.fn() },
    });

    await waitFor(() => expect(screen.getByText(/Tasks could not be loaded:/)).toBeTruthy());
  });

  it('shows the module title and no Back button without an onback', () => {
    render(ModuleScreen, { module: moduleThatFailsToLoad(), active: 0, onselect: vi.fn() });

    expect(screen.getByRole('heading', { level: 1 }).textContent?.trim()).toBe('Tasks');
    expect(screen.queryByRole('button', { name: 'Back' })).toBeNull();
  });

  it('shows a Back button and reports a click when it is given an onback', async () => {
    const onback = vi.fn();
    render(ModuleScreen, { module: moduleThatFailsToLoad(), active: 0, onselect: vi.fn(), onback });

    const back = screen.getByRole('button', { name: 'Back' });
    await fireEvent.click(back);
    expect(onback).toHaveBeenCalled();
  });
});