import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/svelte';
import SubFeaturePill from './SubFeaturePill.svelte';
import { passwords } from '../modules/passwords';

const buttons = () => screen.getAllByRole('button');

describe('SubFeaturePill', () => {
  it('shows one icon button per sub-feature, in order', () => {
    render(SubFeaturePill, { subFeatures: passwords.subFeatures, active: 0, onselect: () => {} });

    expect(buttons().map((b) => b.getAttribute('aria-label'))).toEqual(['Index', 'Generator', 'TOTP']);
    for (const button of buttons()) {
      expect(button.querySelector('svg')).not.toBeNull();
    }
  });

  it('marks the active sub-feature with the accent background', () => {
    render(SubFeaturePill, { subFeatures: passwords.subFeatures, active: 1, onselect: () => {} });

    const generator = screen.getByRole('button', { name: 'Generator' });
    expect(generator.getAttribute('aria-current')).toBe('true');
    expect(generator.getAttribute('class')).toContain('bg-accent-bg');
    expect(screen.getByRole('button', { name: 'Index' }).hasAttribute('aria-current')).toBe(false);
  });

  it('shows a tooltip with the name on hover and on focus', async () => {
    render(SubFeaturePill, { subFeatures: passwords.subFeatures, active: 0, onselect: () => {} });

    expect(screen.queryByRole('tooltip')).toBeNull();
    await fireEvent.mouseEnter(screen.getByRole('button', { name: 'TOTP' }));
    expect(screen.getByRole('tooltip').textContent?.trim()).toBe('TOTP');

    await fireEvent.mouseLeave(screen.getByRole('button', { name: 'TOTP' }));
    expect(screen.queryByRole('tooltip')).toBeNull();

    await fireEvent.focus(screen.getByRole('button', { name: 'Generator' }));
    expect(screen.getByRole('tooltip').textContent?.trim()).toBe('Generator');
  });

  it('reports a click on a sub-feature', async () => {
    const onselect = vi.fn();
    render(SubFeaturePill, { subFeatures: passwords.subFeatures, active: 0, onselect });

    await fireEvent.click(screen.getByRole('button', { name: 'TOTP' }));
    expect(onselect).toHaveBeenCalledWith(2);
  });
});
