import { Given, Then, When } from '@wdio/cucumber-framework';
import { existsSync, mkdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { backend, clickAt, dragPointer, openScreen, pointAt, setValue, typeInto } from './helpers';

// The Work folder of the end-to-end build. wdio.conf.ts sets TASKFLOW_E2E_DIR,
// and the app puts its Work folder under it.
const work = (...parts: string[]) => join(process.env.TASKFLOW_E2E_DIR ?? '', 'Work', ...parts);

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
  // A run left by an earlier scenario holds a client and an activity, and the
  // deletes below are refused while it does. Stopping it saves a timeblock,
  // which the deletes take with the client.
  try {
    await backend('stop_timer');
  } catch {
    // There was no timer to stop.
  }
  for (const client of await backend<Row[]>('list_clients')) await backend('delete_client', { id: client.id });
  for (const activity of await backend<Row[]>('list_activities')) await backend('delete_activity', { id: activity.id });
  rmSync(work(), { recursive: true, force: true });
});

async function openTracker() {
  await openScreen('Tracker');
  // The week navigator is what says Tracker has loaded its week.
  await $('//div[@aria-label="Week navigator"]').waitForDisplayed({ timeout: 10_000 });
  // This week's calendar scrolls to the last whole hour once it appears. A
  // short wait lets that settle before a step scrolls to a point of its own.
  await browser.pause(100);
}

When('I open Tracker', openTracker);
When('I open Tracker again', openTracker);

// The driver's key presses have no default action, so a named button is
// pressed by clicking it.
When('I press {string}', async (name: string) => {
  const target = button(name);
  await target.waitForClickable({ timeout: 5_000 });
  await target.click();
  // Stop saves the run's timeblocks before it turns itself off. A step that
  // opens another screen straight after must not get there first.
  if (name === 'Stop') {
    await browser.waitUntil(async () => !(await target.isEnabled()), {
      timeout: 5_000,
      timeoutMsg: 'Stop never finished saving the run',
    });
  }
});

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
async function choosePicker(item: string) {
  const row = $(`//div[@role="dialog"]//button[normalize-space(.)="${item}"]`);
  await row.waitForDisplayed({ timeout: 5_000 });
  await row.click();
  // Choosing closes the popover, which is how the scenario knows it took.
  await $('//div[@role="dialog"]').waitForExist({ reverse: true, timeout: 5_000 });
}

When('I choose {string}', choosePicker);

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

// The names the picker lists, which is what the database holds. The picker's
// button shows the chosen one, so this reads the open list.
Then('the {string} picker lists {string}', async (name: string, names: string) => {
  await openPicker(name);
  const listed: string[] = [];
  for (const row of await $$(pickerRows(name))) listed.push((await row.getText()).trim());
  expect(listed.sort()).toEqual(names.split(', ').sort());
});

Then('no button {string} is offered', async (name: string) => {
  expect(await $(`//button[normalize-space(.)="${name}"]`).isExisting()).toBe(false);
});

// Escape closes the picker's popover, so the focus moves to its button. What
// must not happen is the module changing underneath.
Then("Backspace and Escape in the picker's field keep the module on the same screen", async () => {
  const screen = () =>
    browser.execute(() => ({
      title: document.querySelector('[data-testid="sub-feature"] h1, [data-testid="settings-page"] h1')?.textContent,
      subFeature: document.querySelector('aside[data-testid="sidebar"] [aria-current="page"]')?.getAttribute('aria-label'),
    }));
  const before = await screen();

  await browser.keys('Backspace');
  expect(await $('//div[@role="dialog"]').isExisting()).toBe(true);

  await browser.keys('Escape');
  await $('//div[@role="dialog"]').waitForExist({ reverse: true, timeout: 5_000 });

  const after = await screen();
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
// The same column as a CSS selector, which is what `pointAt` asks for.
const dayColumn = (date: string) => `div[aria-label="Calendar"] [data-date="${date}"]`;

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

Then('the calendar is scrolled to the last whole hour', async () => {
  const read = () =>
    browser.execute(() => {
      const scroller = document.querySelector('[data-scroll]') as HTMLElement;
      const now = new Date();
      return {
        top: Math.round(scroller.scrollTop),
        expected: Math.min(now.getHours() * 60, scroller.scrollHeight - scroller.clientHeight),
      };
    });

  await browser.waitUntil(async () => {
    const { top, expected } = await read();
    return top === expected;
  }, { timeout: 5_000, timeoutMsg: 'The calendar did not scroll to the last whole hour' });
});

Then('the calendar shows the days from {word} to {word}', async (from: string, to: string) => {  await $(CALENDAR).waitForDisplayed({ timeout: 10_000 });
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

// The whole list, not one row. Every timeblock in the week is read as
// "date, start, end, activity, client" and the sorted lists must be equal, so a
// missing row and an extra row both fail. The first table row is the header.
Then('the list shows exactly these timeblocks', async (table: { raw: () => string[][] }) => {
  const expected = table
    .raw()
    .slice(1)
    .map((cells) => cells.join(' | '))
    .sort();
  const read = async () => {
    const found: string[] = [];
    for (const group of await $$(`${WEEK_LIST}//li[@role="group"]`)) {
      const date = await group.getAttribute('data-date');
      for (const button of await group.$$('.//button')) {
        const label = (await button.getAttribute('aria-label')) ?? '';
        const match = /^(.+) for (.+), (\d\d:\d\d) to (\d\d:\d\d)$/.exec(label);
        found.push(match ? [date, match[3], match[4], match[1], match[2]].join(' | ') : `unreadable: ${label}`);
      }
    }
    return found.sort();
  };
  await $(WEEK_LIST).waitForDisplayed({ timeout: 10_000 });
  let shown: string[] = [];
  await browser.waitUntil(
    async () => {
      shown = await read();
      return JSON.stringify(shown) === JSON.stringify(expected);
    },
    {
      timeout: 10_000,
      timeoutMsg: () => `The list showed these timeblocks, not the expected ones:\n${shown.join('\n')}`,
    },
  );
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

// Seeding timeblocks through the backend, the way a past run would have left
// them.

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

// The timeblock modal

// The WebKit driver trips over a compound predicate, so the modal is found by
// being the one dialog that is modal. A picker's popover is not a modal one.
const MODAL = '//div[@role="dialog"][@aria-modal="true"]';
const modal = () => $(MODAL);
const modalField = (label: string) => $(`${MODAL}//input[@aria-label="${label}"]`);
const modalPickerItem = (item: string) => $(`${MODAL}//ul//button[normalize-space(.)="${item}"]`);

// A minute of the grid is a pixel, so a time's offset in a day column is its
// minutes. This is the one the scenarios use to aim at a slot.
const MINUTES_PER_HOUR = 60;
const slotOffset = (time: string) => {
  const [hours, minutes] = time.split(':').map(Number);
  return hours * MINUTES_PER_HOUR + minutes;
};

When('I click the timeblock from {word} to {word} on {word}', async (start: string, end: string, date: string) => {
  await $(`${DAY_COLUMN(date)}//button[contains(@aria-label, "${start} to ${end}")]`).click();
  await modal().waitForDisplayed({ timeout: 5_000 });
});

When('I click the empty slot at {word} on {word}', async (time: string, date: string) => {
  // The click has to land where a hand would put it, so the pointer goes to
  // real coordinates rather than an element offset. `pointAt` takes a CSS
  // selector, so the day column is found by the date it carries.
  await clickAt(await pointAt(dayColumn(date), slotOffset(time)));
  await modal().waitForDisplayed({ timeout: 5_000 });
});

// The top or bottom edge handle of a block, found by the times in its name. A
// block carries its id and its handles carry it too, so a CSS selector finds
// one without an XPath.
const EDGE_HANDLE = (edge: string, times: string) =>
  `div[aria-label="Calendar"] [data-block]:not([data-edge])[aria-label*="${times}"] [data-edge="${edge}"]`;

When('I drag from the empty slot at {word} on {word} to {word}', async (from: string, date: string, to: string) => {
  await dragPointer(dayColumn(date), slotOffset(from), slotOffset(to));
  await modal().waitForDisplayed({ timeout: 5_000 });
});

When(
  'I drag the {word} edge of the timeblock from {word} to {word} on {word} to {word}',
  async (edge: string, start: string, end: string, _date: string, to: string) => {
    await dragPointer(EDGE_HANDLE(edge, `${start} to ${end}`), null, slotOffset(to));
  },
);

When('I change the modal\'s {word} to {word}', async (field: string, value: string) => {
  const input = modalField(field[0].toUpperCase() + field.slice(1));
  await input.waitForDisplayed({ timeout: 5_000 });
  // The native date input cannot be typed into by the driver.
  if (field === 'date') await setValue(input, value);
  else await typeInto(input, value);
});

When('I change the modal\'s end to {word} and the description to {string}', async (end: string, description: string) => {
  await typeInto(modalField('End'), end);
  await typeInto(modalField('Description'), description);
});

When('I update the timeblock', async () => {
  await button('Update').click();
});

When('I cancel the modal', async () => {
  await button('Cancel').click();
  await modal().waitForExist({ reverse: true, timeout: 5_000 });
});

When('I press Escape in the modal', async () => {
  await browser.keys('Escape');
  await modal().waitForExist({ reverse: true, timeout: 5_000 });
});

When('I ask to delete the timeblock in the modal', async () => {
  // The driver's `button=` selector does not work under an XPath-rooted
  // element, and the icon button is named by its label.
  await $(`${MODAL}//button[@aria-label="Delete"]`).click();
  await $('[role="alertdialog"]').waitForDisplayed({ timeout: 5_000 });
});

When('I choose the client {string} in the modal', async (item: string) => {
  await chooseInModal('Client', item);
});

When('I choose the activity {string} in the modal', async (item: string) => {
  await chooseInModal('Activity', item);
});

async function chooseInModal(picker: 'Client' | 'Activity', item: string) {
  await $(`${MODAL}//button[@aria-label="${picker}"]`).click();
  const row = modalPickerItem(item);
  await row.waitForDisplayed({ timeout: 5_000 });
  await row.click();
}

Then('the modal shows the timeblock {word} from {word} to {word} described {string}', async (
  date: string,
  start: string,
  end: string,
  description: string,
) => {
  await modal().waitForDisplayed({ timeout: 10_000 });
  expect(await modalField('Date').getValue()).toBe(date);
  expect(await modalField('Start').getValue()).toBe(start);
  expect(await modalField('End').getValue()).toBe(end);
  expect(await modalField('Description').getValue()).toBe(description);
});

Then('the modal shows a new timeblock on {word} from {word} to {word}', async (date: string, start: string, end: string) => {
  await modal().waitForDisplayed({ timeout: 10_000 });
  expect(await modalField('Date').getValue()).toBe(date);
  expect(await modalField('Start').getValue()).toBe(start);
  expect(await modalField('End').getValue()).toBe(end);
});

Then('the modal is still open', async () => {
  await modal().waitForDisplayed({ timeout: 5_000 });
});

Then('the message {string} is shown in the modal', async (text: string) => {
  const alert = $(`${MODAL}//p[@role="alert"]`);
  await alert.waitForDisplayed({ timeout: 10_000 });
  await expect(alert).toHaveText(expect.stringContaining(text));
});

Then('the calendar shows no timeblock on {word}', async (date: string) => {
  expect(await $(`${DAY_COLUMN(date)}//button`).isExisting()).toBe(false);
});

Then('no draft is on the calendar', async () => {
  expect(await $('//div[@data-testid="draft"]').isExisting()).toBe(false);
});

// Escape in the modal closes it, which is what the modal is for, so what must
// not happen is the module changing underneath.
Then("Backspace and Escape in the modal's fields keep the module on the same screen", async () => {
  const screen = () =>
    browser.execute(() => ({
      title: document.querySelector('[data-testid="sub-feature"] h1, [data-testid="settings-page"] h1')?.textContent,
      subFeature: document.querySelector('aside[data-testid="sidebar"] [aria-current="page"]')?.getAttribute('aria-label'),
    }));
  const before = await screen();

  await browser.keys('Backspace');
  await modal().waitForDisplayed({ timeout: 5_000 });
  await browser.keys('Escape');
  await modal().waitForExist({ reverse: true, timeout: 5_000 });

  const after = await screen();
  expect(after.title).toBe(before.title);
  expect(after.subFeature).toBe(before.subFeature);
});

// The timer in the top bar

const TIMER = 'div[role="timer"]';
const readTimer = async () => (await $(TIMER).getText()).trim();

// The three fields a run needs, filled the way a person fills them.
Given('the top bar is working on {string} for {string} at {string}', async (description: string, activity: string, client: string) => {
  await typeInto($('input[aria-label="What are you working on?"]'), description);
  await openPicker('Activity');
  await choosePicker(activity);
  await openPicker('Client');
  await choosePicker(client);
});

Then('the top bar is still working on {string} for {string} at {string}', async (description: string, activity: string, client: string) => {
  expect(await $('input[aria-label="What are you working on?"]').getValue()).toBe(description);
  await $(pickerButton('Activity')).waitForDisplayed({ timeout: 10_000 });
  expect(await $(pickerButton('Activity')).getText()).toContain(activity);
  expect(await $(pickerButton('Client')).getText()).toContain(client);
});

Then('the timer reads {string}', async (text: string) => {
  await $(TIMER).waitForDisplayed({ timeout: 10_000 });
  await browser.waitUntil(async () => (await readTimer()) === text, {
    timeout: 10_000,
    timeoutMsg: `The timer never read ${text}`,
  });
});

Then('the timer is counting', async () => {
  const first = await readTimer();
  await browser.pause(1500);
  expect(await readTimer()).not.toBe(first);
});

Then('the timer is frozen', async () => {
  const first = await readTimer();
  await browser.pause(1500);
  expect(await readTimer()).toBe(first);
});

Then('the timer button says {string}', async (label: string) => {
  await button(label).waitForClickable({ timeout: 10_000 });
});

Then('the calendar shows the running timer on {word}', async (date: string) => {
  const shown = $(`${DAY_COLUMN(date)}//*[@data-testid="live"]`);
  await shown.waitForDisplayed({ timeout: 10_000 });
  expect(await shown.getAttribute('aria-label')).toContain('Running timer');
});

// A run's timeblock is drawn around the moment it ran, so the check is that
// the real clock's time of day falls inside it.
Then('the calendar shows one timeblock on {word} covering the time of day', async (date: string) => {
  const blocks = `${DAY_COLUMN(date)}//button[contains(@aria-label, " to ")]`;
  let label = '';
  await browser.waitUntil(
    async () => {
      const shown = $$(blocks);
      if (await shown.length !== 1) return false;
      label = (await shown[0].getAttribute('aria-label')) ?? '';
      return true;
    },
    { timeout: 10_000, timeoutMsg: `The calendar never showed one timeblock on ${date}` },
  );
  const times = /\d\d:\d\d to \d\d:\d\d/.exec(label)?.[0] ?? '';
  const minutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));
  const [from, to] = times.split(' to ').map(minutes);
  const now = new Date();
  expect(from).toBeLessThanOrEqual(now.getHours() * 60 + now.getMinutes());
  expect(to).toBeGreaterThanOrEqual(now.getHours() * 60 + now.getMinutes());
});
