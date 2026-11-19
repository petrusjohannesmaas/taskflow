import { Then, When } from '@wdio/cucumber-framework';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { openScreen, box, resolveColour, setValue } from './helpers';
import { accents } from '../../src/lib/accents';
import { paletteFor } from '../../src/lib/palette';
import type { ThemeId } from '../../src/themes';
import { today } from './tracker.steps';

const work = (...parts: string[]) => join(process.env.TASKFLOW_E2E_DIR ?? '', 'Work', ...parts);

const CLIENT = 'select[aria-label="Client"]';
const START = 'input[aria-label="Start date"]';
const END = 'input[aria-label="End date"]';
const SLICES = '[data-testid="slice"]';
const ROWS = 'table[aria-label="Entries"] tbody tr';
const TOTALS = 'ul[aria-label="Totals"] li';

// How many elements match a CSS selector right now.
const countOf = (selector: string) => browser.execute((css) => document.querySelectorAll(css).length, selector);
const button = (name: string) => $(`//button[normalize-space(.)="${name}"]`);

When('I open Reports', async () => {
  await openScreen('Reports');
  await $(START).waitForDisplayed({ timeout: 10_000 });
});

// A date change reloads the report, so each step waits for the screen to settle.
async function waitForRows(expected: number) {
  await browser.waitUntil(async () => (await countOf(ROWS)) === expected, {
    timeout: 10_000,
    timeoutMsg: `The report table never reached ${expected} rows`,
  });
}

When('I set the start date to {word} and the end date to {word}', async (from: string, to: string) => {
  await setValue($(START), from);
  await setValue($(END), to);
});

When('I set the end date to {word}', async (to: string) => {
  await setValue($(END), to);
});

When('I click Copy', async () => {
  await $('button[aria-label="Copy JSON"]').click();
});

When('I click Save CSV', async () => {
  const save = button('Save CSV');
  await browser.waitUntil(async () => await save.isEnabled(), { timeout: 10_000, timeoutMsg: 'Save CSV stayed disabled' });
  await save.click();
});

When('the file {string} is overwritten with {string}', async (file: string, text: string) => {
  writeFileSync(work(file), text);
});

Then('the report client is {string}', async (name: string) => {
  const select = $(CLIENT);
  await select.waitForDisplayed({ timeout: 10_000 });
  await browser.waitUntil(
    async () => (await browser.execute((el) => (el as unknown as HTMLSelectElement).selectedOptions[0]?.textContent?.trim(), await select)) === name,
    { timeout: 10_000, timeoutMsg: `The report client is not "${name}"` },
  );
});

Then('the report window runs from the first of this month to today', async () => {
  const now = new Date();
  const first = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01`;
  await expect($(START)).toHaveValue(first);
  await expect($(END)).toHaveValue(today());
});

Then('the report table has {int} rows', async (rows: number) => {
  await waitForRows(rows);
});

Then('the report table shows {string}', async (text: string) => {
  const table = $('table[aria-label="Entries"]');
  await table.waitForDisplayed({ timeout: 10_000 });
  await browser.waitUntil(async () => (await table.getText()).includes(text), {
    timeout: 10_000,
    timeoutMsg: `The report table never showed "${text}"`,
  });
});

Then('the overall total is {string}', async (text: string) => {
  const total = $('[data-testid="overall-total"]');
  await browser.waitUntil(async () => (await total.isExisting()) && (await total.getText()).includes(`Total ${text}`), {
    timeout: 10_000,
    timeoutMsg: `The overall total is not "${text}"`,
  });
});

Then('the report totals list shows these activities', async (table: { raw: () => string[][] }) => {
  const expected = table.raw().map((row) => row.map((cell) => cell.trim()));
  await browser.waitUntil(async () => (await countOf(TOTALS)) === expected.length, {
    timeout: 10_000,
    timeoutMsg: 'The totals list never had the expected rows',
  });
  const rows = await $$(TOTALS);
  for (const [index, cells] of expected.entries()) {
    const text = await rows[index].getText();
    for (const cell of cells) expect(text).toContain(cell);
  }
});

Then('the pie chart has the slices {string} and {string}', async (first: string, second: string) => {
  await browser.waitUntil(async () => (await countOf(SLICES)) === 2, { timeout: 10_000, timeoutMsg: 'The pie never had two slices' });
  const titles = await browser.execute(
    (selector) => [...document.querySelectorAll(selector)].map((slice) => slice.querySelector('title')?.textContent),
    SLICES,
  );
  expect(titles).toEqual([first, second]);
});

Then('the report JSON has {int} entries for {string}', async (entries: number, client: string) => {
  const json = await $('pre[aria-label="Report JSON"]').getText();
  const report = JSON.parse(json) as { client: string; entries: unknown[] };
  expect(report.client).toBe(client);
  expect(report.entries).toHaveLength(entries);
});

Then('the report says {string}', async (text: string) => {
  await $(`//*[normalize-space(.)="${text}"]`).waitForDisplayed({ timeout: 10_000 });
});

Then('the report says it saved {string}', async (file: string) => {
  const note = $('//p[starts-with(normalize-space(.), "Saved to")]');
  await note.waitForDisplayed({ timeout: 10_000 });
  expect(await note.getText()).toContain(work(file));
});

Then('the file {string} contains', async (file: string, docString: string) => {
  const expected = `${docString}\n`;
  const path = work(file);
  // Save CSV writes the file from the backend, so it changes a moment after the click.
  let actual = '';
  try {
    await browser.waitUntil(
      () => {
        try {
          actual = readFileSync(path, 'utf8');
        } catch {
          actual = '';
        }
        return actual === expected;
      },
      { timeout: 10_000, interval: 100 },
    );
  } catch {
    // The assertion below reports the contents that did arrive.
  }
  expect(actual).toBe(expected);
});

Then('the report shows the empty state {string}', async (text: string) => {
  await $(`//p[normalize-space(.)="${text}"]`).waitForDisplayed({ timeout: 10_000 });
  expect(await countOf(ROWS)).toBe(0);
});

Then('the report shows the message {string}', async (text: string) => {
  const alert = $('[role="alert"]');
  await alert.waitForDisplayed({ timeout: 10_000 });
  await expect(alert).toHaveText(expect.stringContaining(text));
});

Then('Save CSV is disabled', async () => {
  await expect(button('Save CSV')).toBeDisabled();
});

Then('the JSON block is to the left of the chart', async () => {
  await $('pre[aria-label="Report JSON"]').waitForDisplayed({ timeout: 10_000 });
  const json = await box('pre[aria-label="Report JSON"]');
  const chart = await box('section[aria-label="Activity totals"]');
  expect(json.right).toBeLessThanOrEqual(chart.left);
});

Then('the JSON block is no taller than the chart', async () => {
  const json = await box('pre[aria-label="Report JSON"]');
  const chart = await box('section[aria-label="Activity totals"]');
  expect(json.height).toBeLessThanOrEqual(chart.height + 1);
});

Then('the Copy button is inside the JSON block', async () => {
  await $('pre[aria-label="Report JSON"]').waitForDisplayed({ timeout: 10_000 });
  const json = await box('pre[aria-label="Report JSON"]');
  const copy = await box('button[aria-label="Copy JSON"]');
  expect(copy.left).toBeGreaterThanOrEqual(json.left);
  expect(copy.right).toBeLessThanOrEqual(json.right);
  expect(copy.top).toBeGreaterThanOrEqual(json.top);
  expect(copy.bottom).toBeLessThanOrEqual(json.bottom);
});

Then('Save CSV is under the total', async () => {
  await $('[data-testid="overall-total"]').waitForDisplayed({ timeout: 10_000 });
  const total = await box('[data-testid="overall-total"]');
  const save = await box('[data-testid="save-csv"]');
  expect(save.top).toBeGreaterThanOrEqual(total.bottom);
});

// Compares with palette.ts itself rather than with the legend swatch, because the
// swatch comes from the same colourFor call and would match whatever the accent.
Then('the first pie slice is the first {string} pie colour', async (accentName: string) => {
  await $('[data-testid="slice"]').waitForDisplayed({ timeout: 10_000 });
  const accent = accents.find((item) => item.name === accentName)!.id;
  const theme = (await browser.execute(() => document.documentElement.dataset.theme)) as ThemeId;
  const fill = await browser.execute(
    () => getComputedStyle(document.querySelector('[data-testid="slice"]')!).fill,
  );
  expect(fill).toBe(await resolveColour(paletteFor(accent, theme).pie[0]));
});
