// "00:07:35", the counter the timer shows. An hour carries on past 99, because a
// run is only as long as the day it is in.
export function formatClock(seconds: number): string {
  const whole = Math.max(0, Math.floor(seconds));
  const two = (n: number) => String(n).padStart(2, '0');
  return `${two(Math.floor(whole / 3600))}:${two(Math.floor(whole / 60) % 60)}:${two(whole % 60)}`;
}

// "45 min", "2 h" or "2 h 30 min".
export function formatDuration(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (hours === 0) return `${rest} min`;
  return rest === 0 ? `${hours} h` : `${hours} h ${rest} min`;
}

// The minutes from one HH:MM time to a later one on the same day.
export function minutesBetween(start: string, end: string): number {
  const toMinutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));
  return toMinutes(end) - toMinutes(start);
}

// A typed time as HH:MM, "" for blank input, or null when the text is not a
// 24-hour time. Digits alone are read as hours up to two digits, or as hours and
// minutes from three. A dot or a colon must be followed by exactly two minutes.
export function parseTime(text: string): string | null {
  const trimmed = text.trim();
  if (!trimmed) return '';
  const two = (n: number) => String(n).padStart(2, '0');
  const clock = (hours: number, minutes: number) =>
    hours >= 0 && hours <= 23 && minutes >= 0 && minutes <= 59 ? `${two(hours)}:${two(minutes)}` : null;

  const separated = /^(\d{1,2})[.:](\d{2})$/.exec(trimmed);
  if (separated) return clock(Number(separated[1]), Number(separated[2]));
  if (!/^\d{1,4}$/.test(trimmed)) return null;
  if (trimmed.length <= 2) return clock(Number(trimmed), 0);
  return clock(Number(trimmed.slice(0, -2)), Number(trimmed.slice(-2)));
}

// The next quarter hour, or the time itself when it already sits on one. The
// last quarter of the day is 23:45, so late at night it stays on the same day.
export function nextQuarterHour(now: Date = new Date()): string {
  const two = (n: number) => String(n).padStart(2, '0');
  const total = now.getHours() * 60 + now.getMinutes();
  const quarter = Math.floor(total / 15) * 15;
  const next = quarter === total ? total : Math.min(quarter + 15, 23 * 60 + 45);
  return `${two(Math.floor(next / 60))}:${two(next % 60)}`;
}

// The local date as YYYY-MM-DD, which is how a timeblock stores its date.
export function todayIso(now: Date = new Date()): string {
  const two = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`;
}

// The minutes since midnight of a moment, which is where a time of day counts
// from on the calendar.
export function minutesOfDay(now: Date = new Date()): number {
  return now.getHours() * 60 + now.getMinutes();
}

// The date a number of days before or after another, both as YYYY-MM-DD. It
// counts in UTC, so a clock change can't skip or repeat a day.
export function addDays(date: string, days: number): string {
  const [year, month, day] = date.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
}

// "Monday 12 October 2026", from the parts so the order doesn't depend on the
// locale data's comma.
export function longDate(date: string): string {
  const [year, month, day] = date.split('-').map(Number);
  const parts = new Intl.DateTimeFormat('en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).formatToParts(new Date(Date.UTC(year, month - 1, day)));
  const part = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
  return `${part('weekday')} ${part('day')} ${part('month')} ${part('year')}`;
}
