import { Given, Then, When } from '@wdio/cucumber-framework';
import { existsSync, mkdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { backend, choose, menuItem, MENU, setValue, typeInto } from './helpers';

// The Work folder of the end-to-end build. wdio.conf.ts sets KNIPMES_E2E_DIR,
// and the app puts its Work folder under it.
const work = (...parts: string[]) => join(process.env.KNIPMES_E2E_DIR ?? '', 'Work', ...parts);

const CLIENTS = '//section[@aria-labelledby="clients-heading"]';
const ACTIVITIES = '//section[@aria-labelledby="activities-heading"]';
const listItem = (section: string, name: string) => $(`${section}//li[.//span[normalize-space(.)="${name}"]]`);
const button = (name: string) => $(`//button[normalize-space(.)="${name}"]`);

type Row = { id: number; name: string };

Given('no clients or activities exist', async () => {
  for (const client of await backend<Row[]>('list_clients')) await backend('delete_client', { id: client.id });
  for (const activity of await backend<Row[]>('list_activities')) await backend('delete_activity', { id: activity.id });
  rmSync(work(), { recursive: true, force: true });
});

async function openTracker() {
  if (await $('button[aria-label="Back"]').isExisting()) await $('button[aria-label="Back"]').click();
  await $(MENU).waitForDisplayed({ timeout: 5_000 });
  await (await menuItem('Tasks')).click();
  await $('nav[aria-label="Sub-features"] button[aria-label="Tracker"]').click();
  await $('input[aria-label="New client"]').waitForDisplayed({ timeout: 10_000 });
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

When('I add the client {string}', async (name: string) => {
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
  await $(`button[aria-label="Delete client ${name}"]`).click();
  await $('[role="alertdialog"]').waitForDisplayed({ timeout: 5_000 });
});

When('I ask to delete the activity {string}', async (name: string) => {
  await $(`button[aria-label="Delete activity ${name}"]`).click();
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
  await listItem(CLIENTS, name).waitForDisplayed({ timeout: 10_000 });
});

Then('the client list shows only {string}', async (name: string) => {
  await listItem(CLIENTS, name).waitForDisplayed({ timeout: 10_000 });
  expect((await $$(`${CLIENTS}//li`)).length).toBe(1);
});

Then('the client list is empty', async () => {
  await $(`${CLIENTS}//p[.="No clients yet."]`).waitForDisplayed({ timeout: 10_000 });
});

Then('the activity list shows {string}', async (name: string) => {
  await listItem(ACTIVITIES, name).waitForDisplayed({ timeout: 10_000 });
});

Then('the activity list is empty', async () => {
  await $(`${ACTIVITIES}//p[.="No activities yet."]`).waitForDisplayed({ timeout: 10_000 });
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

// Timeblocks

const BLOCKS = '//ul[@aria-label="Timeblocks"]';
const block = (date: string, start: string) =>
  $(`${BLOCKS}/li[.//span[normalize-space(.)="${date}"] and .//button[@aria-label="Edit timeblock ${date} ${start}"]]`);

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

When(
  'I change the timeblock on {word} at {word} to end at {word} described {string}',
  async (date: string, start: string, end: string, description: string) => {
    await $(`button[aria-label="Edit timeblock ${date} ${start}"]`).click();
    const endField = $('input[aria-label="Edit End"]');
    await endField.waitForDisplayed({ timeout: 5_000 });
    await endField.setValue(end);
    const descriptionField = $('input[aria-label="Edit Description"]');
    await descriptionField.setValue(description);
    await button('Save').click();
  },
);

When('I start editing the timeblock on {word} at {word}', async (date: string, start: string) => {
  await $(`button[aria-label="Edit timeblock ${date} ${start}"]`).click();
  await $('input[aria-label="Edit End"]').waitForDisplayed({ timeout: 5_000 });
});

When('I ask to delete the timeblock on {word} at {word}', async (date: string, start: string) => {
  await $(`button[aria-label="Delete timeblock ${date} ${start}"]`).click();
  await $('[role="alertdialog"]').waitForDisplayed({ timeout: 5_000 });
});

Then('the timeblock date is today', async () => {
  await $('input[aria-label="Date"]').waitForDisplayed({ timeout: 10_000 });
  await expect($('input[aria-label="Date"]')).toHaveValue(today());
});

Then(
  'the timeblock list shows {word} from {word} to {word} lasting {string} for {string} and {string} described {string}',
  async (date: string, start: string, end: string, duration: string, activity: string, client: string, description: string) => {
    const row = block(date, start);
    await row.waitForDisplayed({ timeout: 10_000 });
    const text = await row.getText();
    for (const part of [`${start} to ${end}`, duration, activity, client, description]) expect(text).toContain(part);
  },
);

Then('the timeblock list shows these first lines in order', async (table: { raw: () => string[][] }) => {
  const expected = table.raw().map(([line]) => line);
  await $(`${BLOCKS}/li`).waitForDisplayed({ timeout: 10_000 });
  const rows = await $$(`${BLOCKS}/li`);
  expect(rows.length).toBe(expected.length);
  for (const [index, line] of expected.entries()) expect((await rows[index].getText()).split('\n')[0]).toContain(line);
});

Then('the descriptions in the timeblock list are in the order {string}, {string}, {string}', async (a: string, b: string, c: string) => {
  const expected = [a, b, c];
  const rows = await $$(`${BLOCKS}/li`);
  expect(rows.length).toBe(expected.length);
  for (const [index, description] of expected.entries()) expect(await rows[index].getText()).toContain(description);
});

Then('the timeblock list is empty', async () => {
  await $('//p[.="No timeblocks yet."]').waitForDisplayed({ timeout: 10_000 });
});

Then('the timeblock form asks to add {string} first', async (what: string) => {
  await $(`//p[contains(., "Add ${what} first")]`).waitForDisplayed({ timeout: 10_000 });
  await expect($('input[aria-label="Start"]')).not.toExist();
});

Then('the timeblock form is shown', async () => {
  await $('input[aria-label="Start"]').waitForDisplayed({ timeout: 10_000 });
});
