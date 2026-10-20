// The week and grid maths behind the calendar and the list. Everything here is
// pure, so `calendar.test.ts` covers it without a screen.

import { addDays, longDate } from './format';
import type { Timeblock } from './api';

// One minute of the grid, tall enough to read a line of text in a block.
export const PIXELS_PER_MINUTE = 1;
export const MINUTES_PER_DAY = 24 * 60;
// Every drag and every block lands on this step.
export const STEP_MINUTES = 5;

// The Monday of the week a date falls in. It counts in UTC, so a clock change
// can't move the week.
export function mondayOf(date: string): string {
  const weekday = new Date(`${date}T00:00:00Z`).getUTCDay();
  return addDays(date, -((weekday + 6) % 7));
}

// The five days the calendar shows, Monday to Friday.
export function weekDays(monday: string): string[] {
  return Array.from({ length: 5 }, (_, index) => addDays(monday, index));
}

// The ISO week number, which is the one the label shows.
export function weekNumber(date: string): number {
  // The Thursday of this ISO week decides the year, because a week belongs to
  // the year its Thursday is in.
  const thursday = addDays(date, 3 - ((new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7));
  const firstThursday = `${thursday.slice(0, 4)}-01-04`;
  const start = addDays(firstThursday, -((new Date(`${firstThursday}T00:00:00Z`).getUTCDay() + 6) % 7));
  return Math.round((new Date(`${thursday}T00:00:00Z`).getTime() - new Date(`${start}T00:00:00Z`).getTime()) / (7 * 86400000)) + 1;
}

// "Monday 12 October 2026" split into the parts a label needs.
const parts = (date: string) => {
  const [weekday, day, monthName] = longDate(date).split(' ');
  return { weekday, day, month: monthName };
};

// "12 October".
const shortDate = (date: string) => `${parts(date).day} ${parts(date).month}`;

// The label above the calendar: "This week · W42" for the current week, and the
// date range with the week number for any other.
export function weekLabel(monday: string, today: string): string {
  const sunday = addDays(monday, 6);
  const number = `W${weekNumber(monday)}`;
  if (mondayOf(today) === monday) return `This week · ${number}`;
  const from = shortDate(monday);
  const to = shortDate(sunday);
  // A week inside one month says the month once.
  const range = parts(monday).month === parts(sunday).month ? `${parts(monday).day} to ${to}` : `${from} to ${to}`;
  return `${range} · ${number}`;
}

// Whether a label is the one for the current week, so the screen knows if the
// label is also a way back to it.
export function isWeekLabel(label: string): boolean {
  return label.startsWith('This week');
}

export function toPixels(minutes: number): number {
  return minutes * PIXELS_PER_MINUTE;
}

export function pixelsToMinutes(pixels: number): number {
  return pixels / PIXELS_PER_MINUTE;
}

export function calendarHeight(): number {
  return toPixels(MINUTES_PER_DAY);
}

// Where this week's calendar starts: the last whole hour before the current
// time, in pixels. A minute is a pixel. At 09:40 that is 09:00, or 540 px.
export function hourScrollTop(minutes: number): number {
  return Math.floor(minutes / 60) * 60;
}

// The grid step a start lands on.
export function snapDown(minutes: number): number {
  return Math.max(0, Math.floor(minutes / STEP_MINUTES) * STEP_MINUTES);
}

// The grid step an end lands on, never past the last minute of the day.
export function snapUp(minutes: number): number {
  return Math.min(MINUTES_PER_DAY, Math.ceil(minutes / STEP_MINUTES) * STEP_MINUTES);
}

export function minutesOf(time: string): number {
  return Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));
}

// Where a block sits and how tall it is. A block with no length still has one
// step of height, so it can be seen and grabbed.
export function blockStyle(start: string, end: string): { top: number; height: number } {
  const from = minutesOf(start);
  const to = Math.max(minutesOf(end), from + STEP_MINUTES);
  return { top: toPixels(from), height: toPixels(to - from) };
}

// The live run as the calendar draws it: it ends at the minute the screen is
// on, and its start moves back as the run grows. A paused run stops growing, so
// the block stops with it. Nothing is stored until the run is stopped.
export function liveRange(seconds: number, now: number): { start: string; end: string } {
  const end = Math.min(Math.max(now, 0), MINUTES_PER_DAY - 1);
  return { start: atMinutes(Math.max(end - Math.floor(seconds / 60), 0)), end: atMinutes(end) };
}

// One day of the week's timeblocks, in the order the backend sends them.
export type DayGroup = { date: string; blocks: Timeblock[] };

// The grid step a dragged edge lands on, from the minutes the pointer is at. A
// top edge goes down to the step at or below the pointer and a bottom edge up
// to the step at or above it, the way a click's start and end do, and neither
// leaves the day.
export function edgeMinutes(minutes: number, edge: 'top' | 'bottom'): number {
  const snapped = edge === 'top' ? snapDown(minutes) : snapUp(minutes);
  return Math.max(0, Math.min(snapped, MINUTES_PER_DAY - 1));
}

// The block a drag over empty slots makes, whichever way the pointer went.
export function dragRange(from: number, to: number): { start: string; end: string } {
  const start = edgeMinutes(Math.min(from, to), 'top');
  const end = edgeMinutes(Math.max(from, to), 'bottom');
  return { start: atMinutes(start), end: atMinutes(Math.max(end, start + STEP_MINUTES)) };
}

// The times a block has after one of its edges is dragged to `minutes`. The
// other edge stays where it is, so a block keeps a step in it and both ends
// stay inside the day.
export function resizeRange(start: string, end: string, edge: 'top' | 'bottom', minutes: number): { start: string; end: string } {
  const from = minutesOf(start);
  const to = minutesOf(end);
  if (edge === 'top') return { start: atMinutes(Math.min(edgeMinutes(minutes, edge), to - STEP_MINUTES)), end };
  return { start, end: atMinutes(Math.max(edgeMinutes(minutes, edge), from + STEP_MINUTES)) };
}

// The week grouped by day, only for the days that have any.

// The length a click on an empty slot makes.
export const CLICK_MINUTES = 30;

// "09:00" for the minutes since midnight.
export function atMinutes(minutes: number): string {
  const two = (n: number) => String(n).padStart(2, '0');
  return `${two(Math.floor(minutes / 60))}:${two(minutes % 60)}`;
}

// The block a click makes: from the grid step it landed on, for half an hour,
// never past the last minute of the day.
export function draftFor(clicked: number): { start: string; end: string } {
  const from = snapDown(clicked);
  const to = snapUp(from + CLICK_MINUTES);
  // A block always has at least one step in it, and never reaches past the last
  // minute of the day.
  return { start: atMinutes(from), end: atMinutes(Math.min(Math.max(to, from + STEP_MINUTES), MINUTES_PER_DAY - 1)) };
}

// The week grouped by day, only for the days that have any.
export function groupByDay(timeblocks: Timeblock[]): DayGroup[] {
  const groups = new Map<string, Timeblock[]>();
  for (const block of timeblocks) {
    const day = groups.get(block.date);
    if (day) day.push(block);
    else groups.set(block.date, [block]);
  }
  return [...groups.entries()].sort(([a], [b]) => (a < b ? -1 : 1)).map(([date, blocks]) => ({ date, blocks }));
}