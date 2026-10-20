import { describe, expect, it } from 'vitest';
import {
  arcPath,
  colourFor,
  firstOfMonth,
  pieSlices,
  shareLabel,
  toCsv,
  highlightJson,
  toJson,
  totalMinutes,
  totalsByActivity,
  withMinutes,
  type Entry,
} from './reports';
import { paletteFor } from '../../lib/palette';

const entry = (over: Partial<Entry> = {}): Entry => ({
  date: '2026-10-05',
  start: '09:00',
  end: '10:00',
  minutes: 60,
  activity: 'Design',
  description: '',
  ...over,
});

describe('firstOfMonth', () => {
  it('is the 1st of the current month', () => {
    expect(firstOfMonth(new Date(2026, 9, 10))).toBe('2026-10-01');
    expect(firstOfMonth(new Date(2026, 0, 31))).toBe('2026-01-01');
    expect(firstOfMonth(new Date(2026, 11, 1))).toBe('2026-12-01');
  });
});

describe('withMinutes', () => {
  it('adds the minutes from the start and end times', () => {
    const [first] = withMinutes([{ date: '2026-10-05', start: '09:15', end: '11:45', activity: 'Design', description: 'x' }]);
    expect(first.minutes).toBe(150);
  });
});

describe('totalsByActivity', () => {
  it('adds up the minutes of each activity, largest first', () => {
    const totals = totalsByActivity([
      entry({ activity: 'Admin', minutes: 30 }),
      entry({ activity: 'Design', minutes: 90 }),
      entry({ activity: 'Admin', minutes: 45 }),
      entry({ activity: 'Review', minutes: 75 }),
    ]);

    expect(totals).toEqual([
      { activity: 'Design', minutes: 90 },
      { activity: 'Admin', minutes: 75 },
      { activity: 'Review', minutes: 75 },
    ]);
  });

  it('puts equal totals in alphabetical order', () => {
    const totals = totalsByActivity([entry({ activity: 'Zed', minutes: 60 }), entry({ activity: 'Alpha', minutes: 60 })]);

    expect(totals.map((t) => t.activity)).toEqual(['Alpha', 'Zed']);
  });

  it('is empty for no entries', () => {
    expect(totalsByActivity([])).toEqual([]);
  });
});

describe('totalMinutes', () => {
  it('adds every entry', () => {
    expect(totalMinutes([entry({ minutes: 30 }), entry({ minutes: 45 })])).toBe(75);
    expect(totalMinutes([])).toBe(0);
  });
});

describe('pieSlices', () => {
  it('has angles that add up to 360, each slice starting where the last ended', () => {
    const slices = pieSlices([
      { activity: 'A', minutes: 50 },
      { activity: 'B', minutes: 30 },
      { activity: 'C', minutes: 20 },
    ]);

    expect(slices[0].startAngle).toBe(0);
    for (let i = 1; i < slices.length; i++) expect(slices[i].startAngle).toBeCloseTo(slices[i - 1].endAngle, 9);
    expect(slices.at(-1)!.endAngle).toBeCloseTo(360, 9);
    expect(slices.map((s) => s.endAngle - s.startAngle)).toEqual([expect.closeTo(180, 9), expect.closeTo(108, 9), expect.closeTo(72, 9)]);
    expect(slices.reduce((sum, s) => sum + s.share, 0)).toBeCloseTo(1, 9);
  });

  it('gives one activity the whole circle', () => {
    const slices = pieSlices([{ activity: 'Only', minutes: 125 }]);

    expect(slices).toHaveLength(1);
    expect(slices[0]).toMatchObject({ startAngle: 0, endAngle: 360, share: 1 });
  });

  it('has no slices when the total is zero', () => {
    expect(pieSlices([])).toEqual([]);
    expect(pieSlices([{ activity: 'A', minutes: 0 }])).toEqual([]);
  });

  it('skips an activity with no time', () => {
    const slices = pieSlices([
      { activity: 'A', minutes: 60 },
      { activity: 'B', minutes: 0 },
    ]);

    expect(slices.map((s) => s.activity)).toEqual(['A']);
  });
});

describe('shareLabel', () => {
  it('writes the share as a whole percentage', () => {
    expect(shareLabel(0.625)).toBe('63%');
    expect(shareLabel(1)).toBe('100%');
    expect(shareLabel(0.004)).toBe('0%');
  });
});

describe('colourFor', () => {
  it('takes the six pie colours of the accent and starts again after six', () => {
    const pie = paletteFor('blue', 'dark').pie;
    expect(pie).toHaveLength(6);
    for (let index = 0; index < 6; index += 1) expect(colourFor(index, 'blue', 'dark')).toBe(pie[index]);
    expect(colourFor(6, 'blue', 'dark')).toBe(pie[0]);
    expect(colourFor(13, 'blue', 'dark')).toBe(pie[1]);
  });

  it('changes with the accent and the theme', () => {
    expect(colourFor(0, 'red', 'dark')).not.toBe(colourFor(0, 'blue', 'dark'));
    expect(colourFor(0, 'blue', 'light')).not.toBe(colourFor(0, 'blue', 'dark'));
  });
});

describe('arcPath', () => {
  it('draws a wedge from the centre along an arc', () => {
    expect(arcPath(100, 100, 50, 0, 90)).toBe('M 100 100 L 100 50 A 50 50 0 0 1 150 100 Z');
  });

  it('marks an arc of more than half the circle as large', () => {
    expect(arcPath(100, 100, 50, 0, 270)).toContain('A 50 50 0 1 1');
  });

  it('draws a full circle with two arcs, because one arc cannot', () => {
    const path = arcPath(100, 100, 50, 0, 360);

    expect(path).not.toContain('NaN');
    expect(path.match(/A /g)).toHaveLength(2);
  });
});

describe('toJson', () => {
  it('has the client, the window, the total and each entry with its minutes', () => {
    const text = toJson('Acme Ltd', '2026-10-01', '2026-10-10', [
      entry({ date: '2026-10-05', start: '09:00', end: '10:30', minutes: 90, activity: 'Design', description: 'Brief' }),
    ]);

    expect(JSON.parse(text)).toEqual({
      client: 'Acme Ltd',
      from: '2026-10-01',
      to: '2026-10-10',
      total_minutes: 90,
      entries: [{ date: '2026-10-05', start: '09:00', end: '10:30', minutes: 90, activity: 'Design', description: 'Brief' }],
    });
  });

  it('is indented, so it reads well on screen', () => {
    expect(toJson('A', '2026-10-01', '2026-10-01', [])).toContain('\n  "client": "A"');
  });

  it('has an empty list and a zero total for no entries', () => {
    expect(JSON.parse(toJson('A', '2026-10-01', '2026-10-01', []))).toMatchObject({ total_minutes: 0, entries: [] });
  });
});

describe('highlightJson', () => {
  const text = toJson('Acme Ltd', '2026-10-01', '2026-10-10', [
    entry({ date: '2026-10-05', start: '09:00', end: '10:30', minutes: 90, activity: 'Design', description: 'Brief' }),
  ]);

  it('joins back into the exact JSON it was given', () => {
    expect(highlightJson(text).map((token) => token.text).join('')).toBe(text);
  });

  it('marks keys, string values, numbers and punctuation', () => {
    const tokens = highlightJson(text);
    expect(tokens).toContainEqual({ text: '"client"', kind: 'key' });
    expect(tokens).toContainEqual({ text: '"Acme Ltd"', kind: 'string' });
    expect(tokens).toContainEqual({ text: '90', kind: 'number' });
    expect(tokens).toContainEqual({ text: ':', kind: 'punctuation' });
  });

  it('keeps a string containing a quote or a backslash whole', () => {
    const tricky = JSON.stringify({ note: 'say "hi"', path: 'a\\b' }, null, 2);
    expect(highlightJson(tricky).map((token) => token.text).join('')).toBe(tricky);
  });
});

describe('toCsv', () => {
  it('has the header, then one row per entry', () => {
    const csv = toCsv([
      entry({ date: '2026-10-05', start: '09:00', end: '10:30', minutes: 90, activity: 'Design', description: 'Brief' }),
      entry({ date: '2026-10-06', start: '13:00', end: '13:45', minutes: 45, activity: 'Admin', description: '' }),
    ]);

    expect(csv).toBe(
      'Date,Start,End,Minutes,Activity,Description\n' +
        '2026-10-05,09:00,10:30,90,Design,Brief\n' +
        '2026-10-06,13:00,13:45,45,Admin,\n',
    );
  });

  it('quotes a field with a comma, a quote or a line break, and doubles the quotes', () => {
    const csv = toCsv([
      entry({ activity: 'Design, UX', description: 'Said "hello"' }),
      entry({ description: 'line one\nline two' }),
      entry({ description: 'carriage\rreturn' }),
    ]);

    const rows = csv.split('\n');
    expect(rows[1]).toBe('2026-10-05,09:00,10:00,60,"Design, UX","Said ""hello"""');
    expect(csv).toContain('"line one\nline two"');
    expect(csv).toContain('"carriage\rreturn"');
  });

  it('leaves a plain field unquoted', () => {
    expect(toCsv([entry({ description: 'plain text' })])).toContain(',plain text\n');
  });

  it('is only the header for no entries', () => {
    expect(toCsv([])).toBe('Date,Start,End,Minutes,Activity,Description\n');
  });
});
