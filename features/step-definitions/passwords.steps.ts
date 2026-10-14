import { copyFileSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { Given, Then, When } from '@wdio/cucumber-framework';
import { backend, menuItem, MENU } from './helpers';

const COMMITTED_FIXTURE = resolve('features/fixtures/passwords.kdbx');
const PASSWORD_FIELD = '#vault-password';
const ALERT = '[role="alert"]';
const SEARCH = 'input[aria-label="Search entries"]';

const button = (name: string) => $(`//button[normalize-space(.)="${name}"]`);

// The committed test database, or a copy of it made for the scenario in the
// temporary folder the run uses.
function databasePath(name: string) {
  return name === 'passwords.kdbx' ? COMMITTED_FIXTURE : join(process.env.KNIPMES_E2E_DIR!, name);
}

// The system file dialog cannot be driven, and the app's own calls to it
// cannot be intercepted, so an end-to-end build reads the answer from the
// window. See pickDatabase in src/lib/platform.ts. The answer lasts until the
// page reloads. The real dialog is checked by hand.
async function dialogReturns(answer: string | null) {
  await browser.execute((value) => {
    (window as unknown as { __knipmesDialogAnswer: string | null }).__knipmesDialogAnswer = value;
  }, answer);
}

Given('no database is open or remembered', async () => {
  await backend('e2e_reset_vault');
});

Given('the file dialog will pick {string}', async (name: string) => {
  await dialogReturns(databasePath(name));
});

Given('the file dialog will be cancelled', async () => {
  await dialogReturns(null);
});

Given('a copy of the test database named {string}', (name: string) => {
  copyFileSync(COMMITTED_FIXTURE, databasePath(name));
});

When('the file {string} is deleted', (name: string) => {
  rmSync(databasePath(name));
});

When('I open Passwords', async () => {
  if (await $('button[aria-label="Back"]').isExisting()) await $('button[aria-label="Back"]').click();
  await $(MENU).waitForDisplayed({ timeout: 5_000 });
  await (await menuItem('Passwords')).click();
  await $('section h2').waitForDisplayed({ timeout: 10_000 });
});

When('I press {string}', async (name: string) => {
  const target = button(name);
  await target.waitForClickable({ timeout: 5_000 });
  await target.click();
});

When('I enter the master password {string}', async (password: string) => {
  const field = $(PASSWORD_FIELD);
  await field.waitForDisplayed({ timeout: 10_000 });
  await field.click();
  await field.setValue(password);
});

Then('Passwords offers {string}', async (name: string) => {
  await button(name).waitForDisplayed({ timeout: 10_000 });
});

Then('Passwords does not offer {string}', async (name: string) => {
  await $(PASSWORD_FIELD).waitForDisplayed({ timeout: 10_000 });
  await expect(button(name)).not.toExist();
});

Then('no field for typing a file path is shown', async () => {
  await button('Choose file').waitForDisplayed({ timeout: 10_000 });
  expect(await $$('section input').length).toBe(0);
});

Then('the unlock form names {string}', async (name: string) => {
  await $(PASSWORD_FIELD).waitForDisplayed({ timeout: 10_000 });
  await $(`//p[normalize-space(.)="${name}"]`).waitForDisplayed({ timeout: 5_000 });
});

Then('Passwords shows the error {string}', async (message: string) => {
  await $(ALERT).waitForDisplayed({ timeout: 15_000 });
  expect((await $(ALERT).getText()).trim()).toBe(message);
});

Then('Passwords shows an error naming {string}', async (name: string) => {
  await $(ALERT).waitForDisplayed({ timeout: 15_000 });
  expect(await $(ALERT).getText()).toContain(name);
});

Then('the Index lists {int} entries', async (count: number) => {
  await $(SEARCH).waitForDisplayed({ timeout: 30_000 });
  expect(await $(SEARCH).getAttribute('placeholder')).toBe(`Search ${count} entries`);
});
