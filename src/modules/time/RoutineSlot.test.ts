import { describe, expect, it } from 'vitest';
import { render, screen, within } from '@testing-library/svelte';
import RoutineSlot from './RoutineSlot.svelte';
import type { RoutineItem, RoutineSlot as Slot } from './api';

const stretch: RoutineItem = { id: 1, title: 'Stretch', icon: 'dumbbell', description: 'Ten minutes', state: 'open' };
const read: RoutineItem = { id: 2, title: 'Read', icon: 'book-open', description: '', state: 'open' };
const pray: RoutineItem = { id: 3, title: 'Pray', icon: 'church', description: '', state: 'open' };

function show(items: RoutineItem[], options: { canEdit?: boolean; key?: string; name?: string } = {}) {
  const slot: Slot = { key: options.key ?? 'morning', name: options.name ?? 'Morning', items };
  return render(RoutineSlot, {
    slot,
    canEdit: options.canEdit ?? true,
    onstate: () => {},
    onadd: async () => {},
    onedit: async () => {},
    onremove: async () => {},
  });
}

describe('RoutineSlot', () => {
  it('shows a block as its icon, title, description and buttons', () => {
    show([stretch]);

    const card = document.querySelector('li[data-block]') as HTMLElement;
    expect(within(card).getByText('Stretch')).toBeTruthy();
    expect(within(card).getByText('Ten minutes')).toBeTruthy();
    expect(card.querySelector('[data-icon="dumbbell"]')).toBeTruthy();
    for (const name of ['Edit Stretch', 'Remove Stretch', 'Tick Stretch', 'Cross out Stretch']) {
      expect(within(card).getByRole('button', { name })).toBeTruthy();
    }
  });

  it('shows Add block in every free place and none in a full slot', () => {
    const morning = show([stretch]);
    const afternoon = show([stretch, read, pray], { key: 'afternoon', name: 'Afternoon' });

    expect(within(morning.container).getAllByRole('button', { name: 'Add block' })).toHaveLength(2);
    expect(within(afternoon.container).queryAllByRole('button', { name: 'Add block' })).toHaveLength(0);
  });
});
