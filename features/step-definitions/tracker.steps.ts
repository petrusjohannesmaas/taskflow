import { Given, Then, When } from '@wdio/cucumber-framework';
import { existsSync, mkdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { backend, menuItem, MENU } from './helpers';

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
