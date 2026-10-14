import { Given, Then, When } from '@wdio/cucumber-framework';
import { existsSync, mkdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { backend, choose, menuItem, MENU, setValue, typeInto } from './helpers';

// The Work folder of the end-to-end build. wdio.conf.ts sets KNIPMES_E2E_DIR,
// and the app puts its Work folder under it.
const work = (...parts: string[]) => join(process.env.KNIPMES_E2E_DIR ?? '', 'Work', ...parts);

const button = (name: string) => $(`//button[normalize-space(.)="${name}"]`);

// The two pickers in the top bar. Each is a button showing the choice, and a
// popover with a field and a list. The helpers answer selectors, so one can be
// used to find a single element or several.
const PLURAL: Record<string, string> = { Client: 'Clients', Activity: 'Activities' };
const LOWER: Record<string, string> = { Client: 'clients', Activity: 'activities' };
const pickerButton = (name: string) => `//button[@aria-label="${name}"]`;
const pickerDialog = (name: string) => `//div[@role="dialog"][@aria-label="${name}"]`;
const pickerRows = (name: string) => `//ul[@aria-label="${PLURAL[name] ?? name}"]//li`;
const pickerRow = (name: string, item: string) => `${pickerRows(name)}//button[normalize-space(.)="${item}"]`;
const pickerEmpty = (name: string) => `//p[normalize-space(.)="No ${LOWER[name] ?? name} yet."]`;

// Opens the picker, and leaves an open one open: the button is a toggle.
async function openPicker(name: string) {
  const button = $(pickerButton(name));
  await button.waitForDisplayed({ timeout: 10_000 });
  if ((await button.getAttribute('aria-expanded')) !== 'true') await button.click();
  await $(pickerDialog(name)).waitForDisplayed({ timeout: 5_000 });
}

type Row = { id: number; name: string };

Given('no clients or activities exist', async () => {
  for (const client of await backend<Row[]>('list_clients')) await backend('delete_client', { id: client.id });
  for (const activity of await backend<Row[]>('list_activities')) await backend('delete_activity', { id: activity.id });
  rmSync(work(), { recursive: true, force: true });
});

async function openTracker() {
  if (await $('button[aria-label="Back"]').isExisting()) await $('button[aria-label="Back"]').click();
  await $(MENU).waitForDisplayed({ timeout: 5_000 });
  await (await menuItem('Time')).click();
  await $('nav[aria-label="Sub-features"] button[aria-label="Tracker"]').click();
  // The week navigator is what says Tracker has loaded its week.
  await $('//div[@aria-label="Week navigator"]').waitForDisplayed({ timeout: 10_000 });
}

When('I open Tracker', openTracker);
When('I open Tracker again', openTracker);

Given('the Work folder has {string}', async (file: string) => {
  mkdirSync(dirname(work(file)), { recursive: true });
  writeFileSync(work(file), 'kept');
});

Given('the client {string} exists with the files {string} and {string}', async (name: string, inTime: string, beside: string) => {
  await backend('add_client', { name });
  for (const file of [inTime, beside]) {
    mkdirSync(dirname(work(file)), { recursive: true });
    writeFileSync(work(file), 'kept');
  }
});

Given('the activity {string} exists', async (name: string) => {
  await backend('add_activity', { name });
});

Given('the client {string} exists', async (name: string) => {
  await backend('add_client', { name });
});

When('I open the {string} picker', openPicker);

// Picks an existing name out of whichever picker is open.
When('I choose {string}', async (item: string) => {
  const row = $(`//div[@role="dialog"]//button[normalize-space(.)="${item}"]`);
  await row.waitForDisplayed({ timeout: 5_000 });
  await row.click();
  // Choosing closes the popover, which is how the scenario knows it took.
  await $('//div[@role="dialog"]').waitForExist({ reverse: true, timeout: 5_000 });
});

When('I add the client {string}', async (name: string) => {
  await openPicker('Client');
  const field = $('input[aria-label="New client"]');
  await field.click();
  await field.setValue(name);
  await button('Add client').click();
  // The field empties once the client is added, or the message shows if it was refused.
  await browser.waitUntil(async () => (await field.getValue()) === '' || (await $('[role="alert"]').isExisting()), {
    timeout: 10_000,
    timeoutMsg: 'Adding the client did not finish',
  });
});

When('I add the activity {string}', async (name: string) => {
  await openPicker('Activity');
  const field = $('input[aria-label="New activity"]');
  await field.click();
  await field.setValue(name);
  await button('Add activity').click();
  await browser.waitUntil(async () => (await field.getValue()) === '' || (await $('[role="alert"]').isExisting()), {
    timeout: 10_000,
    timeoutMsg: 'Adding the activity did not finish',
  });
});

When('I focus the {string} field', async (label: string) => {
  const field = $(`input[aria-label="${label}"]`);
  await field.waitForDisplayed({ timeout: 10_000 });
  await field.click();
});

When('I type {string} into the {string} field', async (text: string, label: string) => {
  const field = $(`input[aria-label="${label}"]`);
  await field.click();
  await field.setValue(text);
});

When('I ask to delete the client {string}', async (name: string) => {
  await openPicker('Client');
  await $(`//button[@aria-label="Delete client ${name}"]`).click();
  await $('[role="alertdialog"]').waitForDisplayed({ timeout: 5_000 });
});

When('I ask to delete the activity {string}', async (name: string) => {
  await openPicker('Activity');
  await $(`//button[@aria-label="Delete activity ${name}"]`).click();
  await $('[role="alertdialog"]').waitForDisplayed({ timeout: 5_000 });
});

When('I confirm the deletion', async () => {
  await $('[role="alertdialog"]').$('button=Delete').click();
  await $('[role="alertdialog"]').waitForExist({ reverse: true, timeout: 10_000 });
});

When('I cancel the deletion', async () => {
  await $('[role="alertdialog"]').$('button=Cancel').click();
  await $('[role="alertdialog"]').waitForExist({ reverse: true, timeout: 5_000 });
});

Then('the client list shows {string}', async (name: string) => {
  await $(pickerRow('Client', name)).waitForDisplayed({ timeout: 10_000 });
});

Then('the client list shows only {string}', async (name: string) => {
  await $(pickerRow('Client', name)).waitForDisplayed({ timeout: 10_000 });
  expect(await $$(pickerRows('Client'))).toHaveLength(1);
});

Then('the client list is empty', async () => {
  await $(pickerEmpty('Client')).waitForDisplayed({ timeout: 10_000 });
});

Then('the activity list shows {string}', async (name: string) => {
  await $(pickerRow('Activity', name)).waitForDisplayed({ timeout: 10_000 });
});

Then('the activity list is empty', async () => {
  await $(pickerEmpty('Activity')).waitForDisplayed({ timeout: 10_000 });
});

Then('the {string} picker shows {string}', async (name: string, item: string) => {
  const shown = $(pickerButton(name));
  await shown.waitForDisplayed({ timeout: 10_000 });
  expect((await shown.getText()).trim()).toBe(item);
});

Then('no button {string} is offered', async (name: string) => {
  expect(await $(`//button[normalize-space(.)="${name}"]`).isExisting()).toBe(false);
});

// Escape closes the picker's popover, so the focus moves to its button. What
// must not happen is the module changing underneath.
Then("Backspace and Escape in the picker's field keep the module on the same screen", async () => {
  const screen = () =>
    browser.execute(() => ({
      title: document.querySelector('section h1')?.textContent,
      subFeature: document.querySelector('nav[aria-label="Sub-features"] [aria-current="true"]')?.getAttribute('aria-label'),
      menu: document.querySelector('nav[aria-label="Main menu"]') !== null,
    }));
  const before = await screen();

  await browser.keys('Backspace');
  expect(await $('//div[@role="dialog"]').isExisting()).toBe(true);

  await browser.keys('Escape');
  await $('//div[@role="dialog"]').waitForExist({ reverse: true, timeout: 5_000 });

  const after = await screen();
  expect(after.menu).toBe(false);
  expect(after.title).toBe(before.title);
  expect(after.subFeature).toBe(before.subFeature);
});

Then('the message {string} is shown', async (text: string) => {
  const alert = $('[role="alert"]');
  await alert.waitForDisplayed({ timeout: 10_000 });
  await expect(alert).toHaveText(expect.stringContaining(text));
});

Then('the Time folder of {string} exists', async (name: string) => {
  expect(existsSync(work(name, 'Time')) && statSync(work(name, 'Time')).isDirectory()).toBe(true);
});

Then('the Time folder of {string} is gone', async (name: string) => {
  expect(existsSync(work(name, 'Time'))).toBe(false);
});

Then('no folder named {string} exists in the Work folder', async (name: string) => {
  expect(existsSync(work(name))).toBe(false);
});

Then('the file {string} still exists', async (file: string) => {
  expect(existsSync(work(file))).toBe(true);
});

// The confirmation's text is long, so each part is checked on its own.
Then(/^the confirmation mentions (.+)$/, async (list: string) => {
  const dialog = $('[role="alertdialog"]');
  await dialog.waitForDisplayed({ timeout: 5_000 });
  const text = await dialog.getText();
  for (const [, part] of list.matchAll(/"([^"]+)"/g)) expect(text).toContain(part);
});

// The week views

const NAVIGATOR = '//div[@aria-label="Week navigator"]';
const CALENDAR = '//div[@aria-label="Calendar"]';
const WEEK_LIST = '//ul[@aria-label="Week"]';
const LIST_EMPTY = '//p[normalize-space(.)="No timeblocks this week."]';
const DAY_COLUMN = (date: string) => `//div[@role="group"][starts-with(@aria-label, "Day ${date}")]`;

const navigatorLabel = () => $(`${NAVIGATOR}/button[not(@aria-label)]`);
const navigatorArrow = (direction: 'Previous' | 'Next') => $(`${NAVIGATOR}/button[@aria-label="${direction} week"]`);
const viewButton = (view: 'Calendar' | 'List') => $(`//button[@aria-label="${view} view"]`);
const weekEmpty = () => $(`${WEEK_LIST} | ${LIST_EMPTY}`);
// A day's group in the list names itself with the long date, and carries the
// YYYY-MM-DD date the scenarios use. The WebKit driver trips over a child step
// after an attribute test, so these go through descendants only.
const listRow = (date: string, start: string) =>
  $(`//li[@data-date="${date}"]//button[contains(@aria-label, "${start} to ")]`);
const calendarBlock = (date: string, start: string) =>
  $(`${DAY_COLUMN(date)}//button[contains(@aria-label, "${start} to ")]`);

When('I move to the next week', async () => {
  await navigatorArrow('Next').click();
  await $(CALENDAR).waitForDisplayed({ timeout: 5_000 });
});

When('I move to the previous week', async () => {
  await navigatorArrow('Previous').click();
  await $(CALENDAR).waitForDisplayed({ timeout: 5_000 });
});

When('I go to this week', async () => {
  await navigatorLabel().click();
});

When('I show the list view', async () => {
  await viewButton('List').click();
  await weekEmpty().waitForDisplayed({ timeout: 5_000 });
});

When('I show the calendar view', async () => {
  await viewButton('Calendar').click();
  await $(CALENDAR).waitForDisplayed({ timeout: 5_000 });
});

Then('the week navigator shows {string}', async (label: string) => {
  await $(NAVIGATOR).waitForDisplayed({ timeout: 10_000 });
  expect(await navigatorLabel().getText()).toBe(label);
});

Then('the calendar shows the days from {word} to {word}', async (from: string, to: string) => {
  await $(CALENDAR).waitForDisplayed({ timeout: 10_000 });
  const shown = await $$('//div[@role="group"][starts-with(@aria-label, "Day ")]');
  // Monday to Friday, five columns.
  expect(shown).toHaveLength(5);
  const days: string[] = [];
  for (const day of shown) days.push((await day.getAttribute('aria-label')) ?? '');
  expect(days[0]).toContain(`Day ${from}`);
  expect(days[4]).toContain(`Day ${to}`);
});

Then('the calendar shows a timeblock on {word} from {word} to {word}', async (date: string, start: string, end: string) => {
  const shown = calendarBlock(date, start);
  await shown.waitForDisplayed({ timeout: 10_000 });
  expect(await shown.getAttribute('aria-label')).toContain(`${start} to ${end}`);
});

Then('the calendar shows no timeblock', async () => {
  await $(CALENDAR).waitForDisplayed({ timeout: 10_000 });
  // The week reloads when the screen opens, so one beat is enough for it to land.
  await browser.pause(500);
  expect(await $$('//div[@role="group"][starts-with(@aria-label, "Day ")]//button')).toHaveLength(0);
});

Then('the timeblock for {word} is at {word} and is one hour tall', async (date: string, start: string) => {
  const style = (await calendarBlock(date, start).getAttribute('style')) ?? '';
  const top = Number(/top:\s*([\d.]+)px/.exec(style)?.[1]);
  const height = Number(/height:\s*([\d.]+)px/.exec(style)?.[1]);
  const [hours, minutes] = start.split(':').map(Number);
  // A minute of the grid is a pixel, so the style says where the block sits.
  expect(top).toBe(hours * 60 + minutes);
  expect(height).toBe(60);
});

Then('both timeblocks on {word} are in the same column', async (date: string) => {
  const shown = await $$(`${DAY_COLUMN(date)}//button`);
  expect(shown).toHaveLength(2);
});

Then('the list shows a timeblock on {word} from {word} to {word}', async (date: string, start: string, end: string) => {
  const row = listRow(date, start);
  await row.waitForDisplayed({ timeout: 10_000 });
  expect(await row.getAttribute('aria-label')).toContain(`${start} to ${end}`);
});

Then('the list shows no timeblock', async () => {
  await weekEmpty().waitForDisplayed({ timeout: 5_000 });
  expect(await $(WEEK_LIST).isExisting()).toBe(false);
});

Then('the list shows these days in order', async (table: { raw: () => string[][] }) => {
  const expected = table.raw().map(([day]) => day);
  await $(WEEK_LIST).waitForDisplayed({ timeout: 10_000 });
  const shown = await $$(`${WEEK_LIST}//li[@role="group"]`);
  expect(shown).toHaveLength(expected.length);
  for (const [index, day] of expected.entries()) {
    expect(await shown[index].getAttribute('data-date')).toBe(day);
  }
});

Then('the list row on {word} at {word} shows {string}', async (date: string, start: string, text: string) => {
  const row = listRow(date, start);
  await row.waitForDisplayed({ timeout: 10_000 });
  expect(await row.getText()).toContain(text);
});

Then('the list shows {string}', async (text: string) => {
  await $(`//p[normalize-space(.)="${text}"]`).waitForDisplayed({ timeout: 10_000 });
});

async function idOf(command: 'list_clients' | 'list_activities', name: string): Promise<number> {
  const rows = await backend<Row[]>(command);
  const row = rows.find((r) => r.name === name);
  if (!row) throw new Error(`No ${command} row named "${name}"`);
  return row.id;
}

Given('the client {string} and the activity {string} exist', async (client: string, activity: string) => {
  await backend('add_client', { name: client });
  await backend('add_activity', { name: activity });
});

async function createTimeblock(date: string, start: string, end: string, activity: string, client: string, description: string) {
  await backend('add_timeblock', {
    input: {
      client_id: await idOf('list_clients', client),
      activity_id: await idOf('list_activities', activity),
      date,
      start,
      end,
      description,
    },
  });
}

// The local date, which is what the app calls today.
export function today(): string {
  const now = new Date();
  const two = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`;
}

Given(
  'the timeblock on {word} from {word} to {word} for {string} and {string} described {string} exists',
  createTimeblock,
);

Given(
  'the timeblock today from {word} to {word} for {string} and {string} described {string} exists',
  async (start: string, end: string, activity: string, client: string, description: string) => {
    await createTimeblock(today(), start, end, activity, client, description);
  },
);

When(
  'I record a timeblock on {word} from {word} to {word} for activity {string} and client {string} described {string}',
  async (date: string, start: string, end: string, activity: string, client: string, description: string) => {
    await $('input[aria-label="Date"]').waitForDisplayed({ timeout: 10_000 });
    await setValue($('input[aria-label="Date"]'), date);
    await typeInto($('input[aria-label="Start"]'), start);
    await typeInto($('input[aria-label="End"]'), end);
    await choose($('select[aria-label="Activity"]'), activity);
    await choose($('select[aria-label="Client"]'), client);
    if (description) await typeInto($('input[aria-label="Description"]'), description);
    await button('Add timeblock').click();
  },
);

Then('the timeblock date is today', async () => {
  await $('input[aria-label="Date"]').waitForDisplayed({ timeout: 10_000 });
  await expect($('input[aria-label="Date"]')).toHaveValue(today());
});

Then('the timeblock form asks to add {string} first', async (what: string) => {
  await $(`//p[contains(., "Add ${what} first")]`).waitForDisplayed({ timeout: 10_000 });
  await expect($('input[aria-label="Start"]')).not.toExist();
});

Then('the timeblock form is shown', async () => {
  await $('input[aria-label="Start"]').waitForDisplayed({ timeout: 10_000 });
});
