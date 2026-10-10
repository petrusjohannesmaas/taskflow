import { describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/svelte';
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
      props: { module: moduleThatFailsToLoad(), active: 0, onback: vi.fn(), onselect: vi.fn() },
    });

    await waitFor(() => expect(screen.getByText(/Tasks could not be loaded:/)).toBeTruthy());
  });
});