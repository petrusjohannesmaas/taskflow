import { copyFileSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { Given, Then, When } from '@wdio/cucumber-framework';
import { backend, menuItem, MENU } from './helpers';

const COMMITTED_FIXTURE = resolve('features/fixtures/passwords.kdbx');
const PASSWORD_FIELD = '#vault-password';
const ALERT = '[role="alert"]';
const SEARCH = 'input[aria-label="Search entries"]';

const button = (name: string) => $(`//button[normalize-space(.)="${name}" or @aria-label="${name}"]`);
const row = (title: string) => $(`//li[.//span[normalize-space(.)="${title}"]]`);
// The Nth row with a title, for titles more than one entry shares.
const nth = { first: 0, second: 1 } as const;
const rowAt = async (position: keyof typeof nth, title: string) =>
  (await $$(`//li[.//span[normalize-space(.)="${title}"]]`))[nth[position]];
const rowButton = (label: string, title: string) => row(title).$(`.//button[normalize-space(.)="${label}"]`);
const TITLES = 'section ul li span.font-medium';
const GENERATED = '[aria-label="Generated value"]';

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

Given('the clipboard is set to {string}', async (text: string) => {
  await backend('copy_text', { text });
});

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

async function clipboard() {
  return backend<string>('e2e_read_clipboard');
}

async function clipboardBecomes(expected: string) {
  let last = '';
  await browser.waitUntil(
    async () => {
      last = await clipboard();
      return last === expected;
    },
    { timeout: 5_000, timeoutMsg: `The clipboard never held the expected text, it held "${last}"` },
  );
}

Then('the clipboard holds {string}', clipboardBecomes);

Then('the clipboard holds the generated value', async () => {
  await clipboardBecomes((await $(GENERATED).getText()).trim());
});

When('I unlock the test database', async () => {
  await button('Choose file').waitForClickable({ timeout: 10_000 });
  await button('Choose file').click();
  const field = $(PASSWORD_FIELD);
  await field.waitForDisplayed({ timeout: 10_000 });
  await field.setValue('fixture-password');
  await button('Unlock').click();
  await $(SEARCH).waitForDisplayed({ timeout: 30_000 });
});

// One call reads every title, so a slow machine cannot catch the list half way.
async function titles() {
  return browser.execute(
    (selector) => Array.from(document.querySelectorAll(selector)).map((title) => (title.textContent ?? '').trim()),
    TITLES,
  );
}

When('I search the Index for {string}', async (query: string) => {
  const field = $(SEARCH);
  await field.click();
  await field.setValue(query);
});

Then('the Index shows only the entries {string}', async (expected: string) => {
  const wanted = expected.split(', ');
  let last: string[] = [];
  try {
    await browser.waitUntil(
      async () => {
        last = await titles();
        return JSON.stringify(last) === JSON.stringify(wanted);
      },
      { timeout: 15_000 },
    );
  } catch {
    throw new Error(`The Index did not narrow to ${expected}, it shows ${last.join(', ') || 'nothing'}`);
  }
});

Then('the Index shows no entries', async () => {
  await browser.waitUntil(async () => (await titles()).length === 0, { timeout: 15_000 });
});

Then('Passwords says {string}', async (text: string) => {
  await $(`//*[contains(normalize-space(.), "${text}")]`).waitForDisplayed({ timeout: 10_000 });
});

Then('the entry {string} shows the username {string} and the folder {string}', async (title: string, username: string, folder: string) => {
  const text = await row(title).getText();
  expect(text).toContain(username);
  expect(text).toContain(folder);
});

Then('the entry {string} shows {string}', async (title: string, text: string) => {
  expect(await row(title).getText()).toContain(text);
});

When('I press {string} on the entry {string}', async (label: string, title: string) => {
  await rowButton(label, title).click();
});

Then('the button {string} is shown on the entry {string}', async (label: string, title: string) => {
  await rowButton(label, title).waitForDisplayed({ timeout: 5_000 });
});

Then('the button {string} on the entry {string} is disabled', async (label: string, title: string) => {
  await rowButton(label, title).waitForDisplayed({ timeout: 5_000 });
  expect(await rowButton(label, title).isEnabled()).toBe(false);
});

When('I open Passwords, Generator', async () => {
  if (await $('button[aria-label="Back"]').isExisting()) await $('button[aria-label="Back"]').click();
  await $(MENU).waitForDisplayed({ timeout: 5_000 });
  await (await menuItem('Passwords')).click();
  await $('nav[aria-label="Sub-features"] button[aria-label="Generator"]').click();
  await $(GENERATED).waitForDisplayed({ timeout: 10_000 });
});

Then('the generated value is hidden', async () => {
  await browser.waitUntil(async () => /^•+$/.test((await $(GENERATED).getText()).trim()), { timeout: 5_000 });
});

Then('the generator reports {int} characters', async (count: number) => {
  await $(`//span[starts-with(normalize-space(.), "Characters:")]/span[normalize-space(.)="${count}"]`).waitForDisplayed({ timeout: 5_000 });
});

When('I reveal the generated value', async () => {
  await $('button[aria-label="Reveal"]').click();
  await $('button[aria-label="Hide"]').waitForDisplayed({ timeout: 5_000 });
});

When('I open Passwords, TOTP', async () => {
  if (await $('button[aria-label="Back"]').isExisting()) await $('button[aria-label="Back"]').click();
  await $(MENU).waitForDisplayed({ timeout: 5_000 });
  await (await menuItem('Passwords')).click();
  await $('nav[aria-label="Sub-features"] button[aria-label="TOTP"]').click();
  await $('section h2').waitForDisplayed({ timeout: 10_000 });
});

Then('the TOTP list shows the entries {string}', async (expected: string) => {
  await $(TITLES).waitForDisplayed({ timeout: 10_000 });
  expect((await titles()).sort()).toEqual(expected.split(', ').sort());
});

const CODE = 'section .font-mono';

async function codeOnScreen() {
  await $(CODE).waitForDisplayed({ timeout: 10_000 });
  return (await $(CODE).getText()).trim();
}

Then('the code on screen has {int} digits', async (digits: number) => {
  expect(await codeOnScreen()).toMatch(new RegExp(`^\\d{${digits}}$`));
});

Then('the clipboard holds the code on screen', async () => {
  await clipboardBecomes(await codeOnScreen());
});

When('I press {string} on the {word} {string} entry', async (label: string, position: keyof typeof nth, title: string) => {
  await (await rowAt(position, title)).$(`.//button[normalize-space(.)="${label}"]`).click();
});

Then('the {word} {string} entry offers {string}', async (position: keyof typeof nth, title: string, label: string) => {
  const target = (await rowAt(position, title)).$(`.//button[normalize-space(.)="${label}"]`);
  await target.waitForDisplayed({ timeout: 5_000 });
});
