import { describe, expect, it } from 'vitest';
import { formatDuration, minutesBetween, todayIso } from './format';

describe('formatDuration', () => {
  it('writes minutes alone, whole hours alone, and both together', () => {
    expect(formatDuration(45)).toBe('45 min');
    expect(formatDuration(1)).toBe('1 min');
    expect(formatDuration(120)).toBe('2 h');
    expect(formatDuration(60)).toBe('1 h');
    expect(formatDuration(150)).toBe('2 h 30 min');
    expect(formatDuration(65)).toBe('1 h 5 min');
  });

  it('writes a day or more in hours', () => {
    expect(formatDuration(25 * 60 + 15)).toBe('25 h 15 min');
  });

  it('writes nothing worse than 0 min for zero', () => {
    expect(formatDuration(0)).toBe('0 min');
  });
});

describe('minutesBetween', () => {
  it('works out the minutes from two HH:MM times', () => {
    expect(minutesBetween('09:00', '11:30')).toBe(150);
    expect(minutesBetween('09:15', '09:16')).toBe(1);
    expect(minutesBetween('00:00', '23:59')).toBe(1439);
  });
});

describe('todayIso', () => {
  it('writes the local date as YYYY-MM-DD', () => {
    expect(todayIso(new Date(2026, 9, 10, 23, 59))).toBe('2026-10-10');
    expect(todayIso(new Date(2026, 0, 5, 0, 0))).toBe('2026-01-05');
  });
});
