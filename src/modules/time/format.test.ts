import { describe, expect, it } from 'vitest';
import { addDays, formatClock, formatDuration, longDate, minutesBetween, minutesOfDay, nextQuarterHour, parseTime, todayIso } from './format';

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

describe('formatClock', () => {
  it('writes the counter as HH:MM:SS', () => {
    expect(formatClock(0)).toBe('00:00:00');
    expect(formatClock(1)).toBe('00:00:01');
    expect(formatClock(61)).toBe('00:01:01');
    expect(formatClock(3600)).toBe('01:00:00');
    expect(formatClock(8145)).toBe('02:15:45');
    expect(formatClock(360_000)).toBe('100:00:00');
  });

  it('drops the fraction of a second and never counts backwards', () => {
    expect(formatClock(90.7)).toBe('00:01:30');
    expect(formatClock(-5)).toBe('00:00:00');
  });
});

describe('minutesOfDay', () => {
  it('counts the minutes since midnight', () => {
    expect(minutesOfDay(new Date(2026, 9, 14, 0, 0))).toBe(0);
    expect(minutesOfDay(new Date(2026, 9, 14, 9, 7))).toBe(547);
    expect(minutesOfDay(new Date(2026, 9, 14, 23, 59))).toBe(1439);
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

describe('addDays', () => {
  it('moves a date forward and back by whole days', () => {
    expect(addDays('2026-10-12', 1)).toBe('2026-10-13');
    expect(addDays('2026-10-12', -1)).toBe('2026-10-11');
    expect(addDays('2026-10-12', 0)).toBe('2026-10-12');
  });

  it('crosses month and year ends and leap days', () => {
    expect(addDays('2026-10-31', 1)).toBe('2026-11-01');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2027-01-01', -1)).toBe('2026-12-31');
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29');
    expect(addDays('2027-02-28', 1)).toBe('2027-03-01');
  });

  it('is not thrown off by a clock change', () => {
    expect(addDays('2026-03-28', 1)).toBe('2026-03-29');
    expect(addDays('2026-03-29', 1)).toBe('2026-03-30');
    expect(addDays('2026-10-24', 1)).toBe('2026-10-25');
    expect(addDays('2026-10-25', 1)).toBe('2026-10-26');
  });
});

describe('parseTime', () => {
  it('accepts the agreed forms', () => {
    expect(parseTime('9')).toBe('09:00');
    expect(parseTime('930')).toBe('09:30');
    expect(parseTime('0930')).toBe('09:30');
    expect(parseTime('9:30')).toBe('09:30');
    expect(parseTime('9.30')).toBe('09:30');
    expect(parseTime(' 7:05 ')).toBe('07:05');
    expect(parseTime('21')).toBe('21:00');
    expect(parseTime('2359')).toBe('23:59');
  });

  it('refuses what is not a 24-hour time', () => {
    expect(parseTime('21.5')).toBeNull();
    expect(parseTime('2460')).toBeNull();
    expect(parseTime('24')).toBeNull();
    expect(parseTime('9pm')).toBeNull();
    expect(parseTime('9:3')).toBeNull();
    expect(parseTime('12345')).toBeNull();
    expect(parseTime('abc')).toBeNull();
    expect(parseTime('')).toBe('');
  });
});

describe('nextQuarterHour', () => {
  it('rounds up within the day', () => {
    expect(nextQuarterHour(new Date(2026, 9, 14, 9, 7))).toBe('09:15');
    expect(nextQuarterHour(new Date(2026, 9, 14, 9, 0))).toBe('09:00');
    expect(nextQuarterHour(new Date(2026, 9, 14, 23, 52))).toBe('23:45');
  });
});

describe('longDate', () => {
  it('writes the weekday, the day, the month and the year', () => {
    expect(longDate('2026-10-12')).toBe('Monday 12 October 2026');
    expect(longDate('2026-10-11')).toBe('Sunday 11 October 2026');
    expect(longDate('2027-01-01')).toBe('Friday 1 January 2027');
  });
});
