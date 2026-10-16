import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/svelte';
import Cog from '@lucide/svelte/icons/cog';
import SubFeaturePill from './SubFeaturePill.svelte';
import { settings } from '../modules/settings';

const buttons = () => screen.getAllByRole('button');

describe('SubFeaturePill', () => {
  it('shows one icon button per sub-feature, in order', () => {
    render(SubFeaturePill, { subFeatures: settings.subFeatures, active: 0, onselect: () => {} });

    expect(buttons().map((b) => b.getAttribute('aria-label'))).toEqual(['Appearance', 'API Keys', 'Update']);
    for (const button of buttons()) {
      expect(button.querySelector('svg')).not.toBeNull();
    }
  });

  it('marks the active sub-feature with the accent background', () => {
    render(SubFeaturePill, { subFeatures: settings.subFeatures, active: 1, onselect: () => {} });

    const keys = screen.getByRole('button', { name: 'API Keys' });
    expect(keys.getAttribute('aria-current')).toBe('true');
    expect(keys.getAttribute('class')).toContain('bg-accent-bg');
    expect(screen.getByRole('button', { name: 'Appearance' }).hasAttribute('aria-current')).toBe(false);
  });

  it('shows a tooltip with the name on hover and on focus', async () => {
    render(SubFeaturePill, { subFeatures: settings.subFeatures, active: 0, onselect: () => {} });

    expect(screen.queryByRole('tooltip')).toBeNull();
    await fireEvent.mouseEnter(screen.getByRole('button', { name: 'Update' }));
    expect(screen.getByRole('tooltip').textContent?.trim()).toBe('Update');

    await fireEvent.mouseLeave(screen.getByRole('button', { name: 'Update' }));
    expect(screen.queryByRole('tooltip')).toBeNull();

    await fireEvent.focus(screen.getByRole('button', { name: 'API Keys' }));
    expect(screen.getByRole('tooltip').textContent?.trim()).toBe('API Keys');
  });

  it('reports a click on a sub-feature', async () => {
    const onselect = vi.fn();
    render(SubFeaturePill, { subFeatures: settings.subFeatures, active: 0, onselect });

    await fireEvent.click(screen.getByRole('button', { name: 'Update' }));
    expect(onselect).toHaveBeenCalledWith(2);
  });

  describe('the action button', () => {
    const action = { name: 'Settings', icon: Cog, onclick: vi.fn() };

    it('is drawn last, after the sub-features and a divider, with no current marker', () => {
      render(SubFeaturePill, { subFeatures: settings.subFeatures, active: 0, onselect: () => {}, action });

      expect(buttons().map((b) => b.getAttribute('aria-label'))).toEqual([
        'Appearance',
        'API Keys',
        'Update',
        'Settings',
      ]);
      expect(screen.getByRole('button', { name: 'Settings' }).hasAttribute('aria-current')).toBe(false);
      expect(buttons().at(-1)?.querySelector('svg')).not.toBeNull();
    });

    it('is a real button, so a click reports to its own handler', async () => {
      const onclick = vi.fn();
      render(SubFeaturePill, {
        subFeatures: settings.subFeatures,
        active: 0,
        onselect: () => {},
        action: { ...action, onclick },
      });

      const gear = screen.getByRole('button', { name: 'Settings' });
      expect(gear.tagName).toBe('BUTTON');
      await fireEvent.click(gear);
      expect(onclick).toHaveBeenCalled();
    });

    it('is highlighted and takes the focus when it is the active stop', () => {
      render(SubFeaturePill, {
        subFeatures: settings.subFeatures,
        active: 0,
        onselect: () => {},
        action,
        actionActive: true,
      });

      const gear = screen.getByRole('button', { name: 'Settings' });
      expect(gear.getAttribute('aria-current')).toBe('true');
      expect(gear.getAttribute('class')).toContain('bg-accent-bg');
      expect(document.activeElement).toBe(gear);
      expect(screen.getByRole('button', { name: 'Appearance' }).hasAttribute('aria-current')).toBe(false);
    });

    it('shows a tooltip with its own name', async () => {
      render(SubFeaturePill, { subFeatures: settings.subFeatures, active: 0, onselect: () => {}, action });

      await fireEvent.mouseEnter(screen.getByRole('button', { name: 'Settings' }));
      expect(screen.getByRole('tooltip').textContent?.trim()).toBe('Settings');
    });
  });
});