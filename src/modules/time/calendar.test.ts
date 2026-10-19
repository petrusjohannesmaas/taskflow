import { describe, expect, it } from 'vitest';
import {
  MINUTES_PER_DAY,
  STEP_MINUTES,
  blockStyle,
  calendarHeight,
  draftFor,
  dragRange,
  edgeMinutes,
  groupByDay,
  hourScrollTop,
  isWeekLabel,
  liveRange,
  minutesOf,
  mondayOf,
  pixelsToMinutes,
  resizeRange,
  snapDown,
  snapUp,
  toPixels,
  weekDays,
  weekLabel,
  weekNumber,
  PIXELS_PER_MINUTE,
} from './calendar';

import type { Timeblock } from './api';

// The grid maths has no screen in it, so these tests are plain functions.

describe('mondayOf', () => {
  it('leaves a Monday where it is', () => {
    expect(mondayOf('2026-10-12')).toBe('2026-10-12');
  });

  it('goes back to the Monday of a Wednesday', () => {
    expect(mondayOf('2026-10-14')).toBe('2026-10-12');
  });

  it('goes back six days from a Sunday', () => {
    expect(mondayOf('2026-10-18')).toBe('2026-10-12');
  });

  it('goes back across a month and a year', () => {
    expect(mondayOf('2026-01-01')).toBe('2025-12-29');
    expect(mondayOf('2027-01-01')).toBe('2026-12-28');
  });
});

describe('weekDays', () => {
  it('gives Monday to Friday', () => {
    expect(weekDays('2026-10-12')).toEqual(['2026-10-12', '2026-10-13', '2026-10-14', '2026-10-15', '2026-10-16']);
  });

  it('follows the Monday into the next month', () => {
    expect(weekDays('2026-10-26')).toEqual(['2026-10-26', '2026-10-27', '2026-10-28', '2026-10-29', '2026-10-30']);
  });
});

describe('weekNumber', () => {
  it('counts the ISO week', () => {
    expect(weekNumber('2026-10-12')).toBe(42);
    expect(weekNumber('2025-12-29')).toBe(1);
  });

  it('counts a year with 53 ISO weeks', () => {
    // 2020 started on a Wednesday, so its last week runs to 3 January 2021.
    expect(weekNumber('2020-12-28')).toBe(53);
    expect(weekNumber('2015-12-28')).toBe(53);
  });

  it('counts the first days of a year into the last week of the one before', () => {
    // 2026 started on a Thursday, so it has 53 weeks, and 2027 has 52.
    expect(weekNumber('2026-12-28')).toBe(53);
    expect(weekNumber('2027-01-01')).toBe(53);
    expect(weekNumber('2027-12-27')).toBe(52);
  });
});

describe('weekLabel', () => {
  it('calls the current week this week', () => {
    expect(weekLabel('2026-10-12', '2026-10-14')).toBe('This week · W42');
  });

  it('gives the date range and the week number for another week', () => {
    expect(weekLabel('2026-10-19', '2026-10-14')).toBe('19 to 25 October · W43');
  });

  it('spells out both months when the week runs across two', () => {
    expect(weekLabel('2026-10-26', '2026-10-14')).toBe('26 October to 1 November · W44');
  });

  it('gives both ends in full when only the year changes', () => {
    expect(weekLabel('2025-12-29', '2026-10-14')).toBe('29 December to 4 January · W1');
  });

  it('calls a week this week only when it holds today', () => {
    expect(isWeekLabel('This week · W42')).toBe(true);
    expect(isWeekLabel('19 to 25 October · W43')).toBe(false);
    expect(weekLabel('2026-10-05', '2026-10-05')).toBe('This week · W41');
    expect(weekLabel('2026-10-05', '2026-10-14')).toBe('5 to 11 October · W41');
  });
});

describe('the grid', () => {
  it('turns minutes into pixels and back', () => {
    expect(toPixels(0)).toBe(0);
    expect(toPixels(60)).toBe(PIXELS_PER_MINUTE * 60);
    expect(toPixels(MINUTES_PER_DAY)).toBe(calendarHeight());
    for (const minutes of [0, 5, 137, 543, 1439]) expect(pixelsToMinutes(toPixels(minutes))).toBe(minutes);
  });

  it('snaps to the five-minute step, down for a start and up for an end', () => {
    expect(snapDown(542)).toBe(540);
    expect(snapDown(540)).toBe(540);
    expect(snapUp(541)).toBe(545);
    expect(snapUp(545)).toBe(545);
  });

  it('snaps at the edges of the day', () => {
    expect(snapDown(0)).toBe(0);
    expect(snapUp(MINUTES_PER_DAY - 1)).toBe(MINUTES_PER_DAY);
  });

  it('never snaps past the last minute of the day', () => {
    expect(snapUp(MINUTES_PER_DAY - 1)).toBe(MINUTES_PER_DAY);
  });

  it('reads the minutes of an HH:MM time', () => {
    expect(minutesOf('00:00')).toBe(0);
    expect(minutesOf('09:00')).toBe(540);
    expect(minutesOf('23:59')).toBe(1439);
  });
});

describe('draftFor', () => {
  it('makes half an hour from the grid step the click landed on', () => {
    expect(draftFor(542)).toEqual({ start: '09:00', end: '09:30' });
    expect(draftFor(540)).toEqual({ start: '09:00', end: '09:30' });
    expect(draftFor(0)).toEqual({ start: '00:00', end: '00:30' });
  });

  it('never runs past the last minute of the day', () => {
    expect(draftFor(1439)).toEqual({ start: '23:55', end: '23:59' });
    expect(draftFor(1400)).toEqual({ start: '23:20', end: '23:50' });
  });

  it('always leaves a block with time in it', () => {
    for (let minutes = 0; minutes < MINUTES_PER_DAY; minutes += STEP_MINUTES) {
      const { start, end } = draftFor(minutes);
      expect(minutesOf(end)).toBeGreaterThan(minutesOf(start));
    }
  });
});

describe('edgeMinutes', () => {
  it('puts a dragged top edge on the grid step at or below the pointer', () => {
    expect(edgeMinutes(547, 'top')).toBe(545);
    expect(edgeMinutes(540, 'top')).toBe(540);
    expect(edgeMinutes(543, 'top')).toBe(540);
  });

  it('puts a dragged bottom edge on the grid step at or above the pointer', () => {
    expect(edgeMinutes(547, 'bottom')).toBe(550);
    expect(edgeMinutes(540, 'bottom')).toBe(540);
    expect(edgeMinutes(543, 'bottom')).toBe(545);
  });

  it('keeps both edges inside the day', () => {
    expect(edgeMinutes(-30, 'top')).toBe(0);
    expect(edgeMinutes(-30, 'bottom')).toBe(0);
    expect(edgeMinutes(MINUTES_PER_DAY - 1, 'bottom')).toBe(MINUTES_PER_DAY - 1);
    expect(edgeMinutes(MINUTES_PER_DAY + 60, 'top')).toBe(MINUTES_PER_DAY - 1);
  });
});

describe('dragRange', () => {
  it('makes a block of the dragged length', () => {
    expect(dragRange(540, 600)).toEqual({ start: '09:00', end: '10:00' });
    expect(dragRange(600, 540)).toEqual({ start: '09:00', end: '10:00' });
    expect(dragRange(547, 602)).toEqual({ start: '09:05', end: '10:05' });
  });

  it('rounds the end out and the start down, so the block is never shorter than the drag', () => {
    expect(dragRange(543, 543)).toEqual({ start: '09:00', end: '09:05' });
    expect(dragRange(540, 541)).toEqual({ start: '09:00', end: '09:05' });
  });

  it('never runs past the last minute of the day', () => {
    expect(dragRange(1400, MINUTES_PER_DAY + 60)).toEqual({ start: '23:20', end: '23:59' });
  });
});

describe('resizeRange', () => {
  it('moves one edge and leaves the other', () => {
    expect(resizeRange('09:00', '10:00', 'bottom', 660)).toEqual({ start: '09:00', end: '11:00' });
    expect(resizeRange('09:00', '10:00', 'top', 480)).toEqual({ start: '08:00', end: '10:00' });
    expect(resizeRange('09:00', '10:00', 'bottom', 547)).toEqual({ start: '09:00', end: '09:10' });
  });

  it('keeps a block one step long, whichever edge moves', () => {
    expect(resizeRange('09:00', '10:00', 'bottom', 300)).toEqual({ start: '09:00', end: '09:05' });
    expect(resizeRange('09:00', '10:00', 'top', 900)).toEqual({ start: '09:55', end: '10:00' });
  });

  it('keeps both edges inside the day', () => {
    expect(resizeRange('09:00', '10:00', 'top', -60)).toEqual({ start: '00:00', end: '10:00' });
    expect(resizeRange('09:00', '10:00', 'bottom', MINUTES_PER_DAY + 60)).toEqual({ start: '09:00', end: '23:59' });
    expect(resizeRange('23:00', '23:59', 'bottom', MINUTES_PER_DAY + 60)).toEqual({ start: '23:00', end: '23:59' });
  });
});

describe('hourScrollTop', () => {
  it('starts at the last whole hour before the current time', () => {
    expect(hourScrollTop(580)).toBe(540);
    expect(hourScrollTop(547)).toBe(540);
    expect(hourScrollTop(600)).toBe(600);
  });

  it('is at the top just after midnight', () => {
    expect(hourScrollTop(0)).toBe(0);
    expect(hourScrollTop(30)).toBe(0);
    expect(hourScrollTop(59)).toBe(0);
  });

  it('gives the last whole hour late in the day', () => {
    expect(hourScrollTop(MINUTES_PER_DAY - 1)).toBe(1380);
  });
});

describe('blockStyle', () => {
  it('puts a block at its start and gives it its length', () => {
    expect(blockStyle('09:00', '10:30')).toEqual({ top: toPixels(540), height: toPixels(90) });
  });

  it('never gives a block no height', () => {
    expect(blockStyle('09:00', '09:00').height).toBeGreaterThan(0);
  });
});

describe('liveRange', () => {
  it('ends at the current minute and starts a run ago', () => {
    expect(liveRange(0, 547)).toEqual({ start: '09:07', end: '09:07' });
    expect(liveRange(3600, 547)).toEqual({ start: '08:07', end: '09:07' });
    expect(liveRange(1800, 600)).toEqual({ start: '09:30', end: '10:00' });
    expect(liveRange(90, 600)).toEqual({ start: '09:59', end: '10:00' });
  });

  it('keeps a run that started before midnight on the day it is in', () => {
    expect(liveRange(3600, 10)).toEqual({ start: '00:00', end: '00:10' });
    expect(liveRange(120, MINUTES_PER_DAY - 1)).toEqual({ start: '23:57', end: '23:59' });
  });
});

describe('groupByDay', () => {
  const block = (date: string, start: string): Timeblock => ({
    id: 1,
    client_id: 1,
    client: 'Acme Ltd',
    activity_id: 1,
    activity: 'Design',
    date,
    start,
    end: '23:59',
    description: '',
  });

  it('gives one group per day, in date order', () => {
    const groups = groupByDay([block('2026-10-12', '09:00'), block('2026-10-14', '09:00'), block('2026-10-12', '14:00')]);

    expect(groups.map((g) => g.date)).toEqual(['2026-10-12', '2026-10-14']);
    // Within a day the backend's order is kept.
    expect(groups[0].blocks.map((b) => b.start)).toEqual(['09:00', '14:00']);
    expect(groups[1].blocks.map((b) => b.start)).toEqual(['09:00']);
  });

  it('leaves out the days with nothing on them', () => {
    expect(groupByDay([])).toEqual([]);
    expect(groupByDay([block('2026-10-17', '09:00')])).toHaveLength(1);
  });
});