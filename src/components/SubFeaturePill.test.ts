import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/svelte';
import SubFeaturePill from './SubFeaturePill.svelte';
import { time } from '../modules/registry';

const buttons = () => screen.getAllByRole('button');

describe('SubFeaturePill', () => {
  it('shows one icon button per sub-feature, in order', () => {
    render(SubFeaturePill, { subFeatures: time.subFeatures, active: 0, onselect: () => {} });

    expect(buttons().map((b) => b.getAttribute('aria-label'))).toEqual(['Tasks', 'Routines', 'Tracker', 'Reports']);
    for (const button of buttons()) {
      expect(button.querySelector('svg')).not.toBeNull();
    }
  });

  it('marks the active sub-feature with the accent background', () => {
    render(SubFeaturePill, { subFeatures: time.subFeatures, active: 1, onselect: () => {} });

    const routines = screen.getByRole('button', { name: 'Routines' });
    expect(routines.getAttribute('aria-current')).toBe('true');
    expect(routines.getAttribute('class')).toContain('bg-primary');
    expect(screen.getByRole('button', { name: 'Tasks' }).hasAttribute('aria-current')).toBe(false);
  });

  it('has no gear or action button', () => {
    render(SubFeaturePill, { subFeatures: time.subFeatures, active: 0, onselect: () => {} });

    expect(screen.queryByRole('button', { name: 'Settings' })).toBeNull();
    expect(screen.queryByRole('separator')).toBeNull();
  });

  it('shows a tooltip with the name on hover and on focus', async () => {
    render(SubFeaturePill, { subFeatures: time.subFeatures, active: 0, onselect: () => {} });

    expect(screen.queryByRole('tooltip')).toBeNull();
    await fireEvent.mouseEnter(screen.getByRole('button', { name: 'Tracker' }));
    expect(screen.getByRole('tooltip').textContent?.trim()).toBe('Tracker');

    await fireEvent.mouseLeave(screen.getByRole('button', { name: 'Tracker' }));
    expect(screen.queryByRole('tooltip')).toBeNull();

    await fireEvent.focus(screen.getByRole('button', { name: 'Routines' }));
    expect(screen.getByRole('tooltip').textContent?.trim()).toBe('Routines');
  });

  it('reports a click on a sub-feature', async () => {
    const onselect = vi.fn();
    render(SubFeaturePill, { subFeatures: time.subFeatures, active: 0, onselect });

    await fireEvent.click(screen.getByRole('button', { name: 'Reports' }));
    expect(onselect).toHaveBeenCalledWith(3);
  });
});
