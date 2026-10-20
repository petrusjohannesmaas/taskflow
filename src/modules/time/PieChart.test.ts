import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/svelte';
import PieChart from './PieChart.svelte';
import { paletteFor } from '../../lib/palette';

const totals = [
  { activity: 'Design', minutes: 60 },
  { activity: 'Admin', minutes: 30 },
  { activity: 'Review', minutes: 30 },
];

describe('PieChart', () => {
  it('draws one slice per activity, sized by time', () => {
    render(PieChart, { totals });

    const slices = screen.getAllByTestId('slice');
    expect(slices).toHaveLength(3);
    expect(slices.map((s) => s.getAttribute('data-share'))).toEqual(['0.5', '0.25', '0.25']);
  });

  it('colours the slices from the accent palette in order', () => {
    render(PieChart, { totals });

    expect(screen.getAllByTestId('slice').map((s) => s.getAttribute('fill'))).toEqual(
      paletteFor('blue', 'dark').pie.slice(0, 3),
    );
  });

  it('follows the accent and theme it is given', () => {
    const palette = paletteFor('red', 'light');
    render(PieChart, { totals, accent: 'red', theme: 'light' });

    expect(screen.getAllByTestId('slice').map((s) => s.getAttribute('fill'))).toEqual(palette.pie.slice(0, 3));
  });

  it('labels each slice with its name and share', () => {
    render(PieChart, { totals });

    const labels = screen.getAllByTestId('slice').map((s) => s.querySelector('title')?.textContent);
    expect(labels).toEqual(['Design 50%', 'Admin 25%', 'Review 25%']);
    expect(screen.getByRole('img', { name: 'Time by activity' })).toBeTruthy();
  });

  it('fills the whole circle for a single activity, without a broken path', () => {
    render(PieChart, { totals: [{ activity: 'Only', minutes: 90 }] });

    const slice = screen.getByTestId('slice');
    expect(slice.getAttribute('d')).not.toContain('NaN');
    expect(slice.getAttribute('data-share')).toBe('1');
  });

  it('draws nothing when there is no time', () => {
    render(PieChart, { totals: [] });

    expect(screen.queryAllByTestId('slice')).toHaveLength(0);
  });
});
