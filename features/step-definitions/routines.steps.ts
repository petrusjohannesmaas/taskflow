import { Given, Then, When } from '@wdio/cucumber-framework';
import { backend, openScreen } from './helpers';

const DATE = '[data-testid="routine-date"]';
const WEEKEND = "It's weekend, enjoy your family time.";
const DIALOG = '[data-testid="block-dialog"]';
const CONFIRM = '[role="alertdialog"]';

const slotKey = (name: string) => name.toLowerCase();
const slotSelector = (name: string) => `section[data-slot="${slotKey(name)}"]`;
const slotSection = (name: string) => $(slotSelector(name));
const blockRow = (title: string) => $(`//li[@data-block][.//h4[normalize-space(.)="${title}"]]`);
const stateButton = (verb: 'Tick' | 'Cross out', title: string) => $(`button[aria-label="${verb} ${title}"]`);

Given('no routine items exist', async () => {
  await backend('e2e_reset_routines');
});

// The app reads today from the backend, so moving the date moves the screen
// the next time it loads.
Given('today is {word}', async (date: string) => {
  await backend('e2e_set_today', { date });
});

// A block made here starts today, so a scenario builds history by moving the
// date first. The icon and description are optional on the card.
async function addBlocks(slot: string, titles: string[]) {
  for (const title of titles) {
    await backend('add_routine_item', { slot: slotKey(slot), title, icon: 'circle-check', description: '' });
  }
}

Given('the {string} slot has the block {string}', async (slot: string, title: string) => {
  await addBlocks(slot, [title]);
});

Given('the {string} slot has the blocks {string}', async (slot: string, titles: string) => {
  await addBlocks(slot, titles.split(', '));
});

async function openRoutines() {
  await openScreen('Routines');
  await $(DATE).waitForDisplayed({ timeout: 10_000 });
}

When('I open Routines', openRoutines);
When('I open Routines again', openRoutines);

async function pressSwitcher(label: string) {
  const before = await $(DATE).getText();
  await $(`//button[@aria-label="${label}" or normalize-space(.)="${label}"]`).click();
  // The date changes when the day loads. Today can leave it as it was.
  if (label !== 'Today') await browser.waitUntil(async () => (await $(DATE).getText()) !== before, { timeout: 10_000 });
}

When('I press {string} on the day switcher', pressSwitcher);

When('I press {string} on the day switcher {int} times', async (label: string, times: number) => {
  for (let i = 0; i < times; i++) await pressSwitcher(label);
});

When('I tick {string}', async (title: string) => {
  await stateButton('Tick', title).click();
  await settledAfterChange();
});

When('I cross out {string}', async (title: string) => {
  await stateButton('Cross out', title).click();
  await settledAfterChange();
});

// A change reloads the day, and the state buttons are disabled until it has.
// The edit and remove buttons stay disabled on a past day, so they don't count.
async function settledAfterChange() {
  await browser.waitUntil(async () => (await $$('li button[aria-pressed]:disabled').length) === 0, { timeout: 10_000 });
}

Then('Routines shows the date {string}', async (date: string) => {
  await browser.waitUntil(async () => (await $(DATE).getText()) === date, {
    timeout: 10_000,
    timeoutMsg: `The date did not become "${date}"`,
  });
});

// The heading of each slot, in the order they show.
Then('the Routines slots are {string}', async (names: string) => {
  await $(`${slotSelector('Morning')} h3`).waitForDisplayed({ timeout: 10_000 });
  const headings = await $$('section[data-slot] h3');
  const shown = await headings.map(async (h) => (await h.getText()).trim());
  expect(shown.join(', ')).toBe(names);
});

Then('the {string} slot shows the icon {string}', async (slot: string, icon: string) => {
  await $(`${slotSelector(slot)} h3 [data-icon="${icon}"]`).waitForDisplayed({ timeout: 10_000 });
});

// The dashed cards that fill a slot's free places.
Then('the {string} slot shows {int} "Add block" cards', async (slot: string, count: number) => {
  const cards = await $$(`${slotSelector(slot)} button[aria-label="Add block"]`);
  expect(cards.length).toBe(count);
});

Then('the {string} slot lists the blocks {string}', async (slot: string, titles: string) => {
  const shown = () => $$(`${slotSelector(slot)} li[data-block] h4`).map((h) => h.getText());
  await browser.waitUntil(async () => (await shown()).join(', ') === titles, {
    timeout: 10_000,
    timeoutMsg: `The "${slot}" slot did not list "${titles}"`,
  });
});

Then('the {string} slot shows no blocks', async (slot: string) => {
  await browser.waitUntil(async () => (await $$(`${slotSelector(slot)} li[data-block]`)).length === 0, {
    timeout: 10_000,
    timeoutMsg: `The "${slot}" slot still showed a block`,
  });
});

Then('the block {string} shows the icon {string}', async (title: string, icon: string) => {
  await blockRow(title).$(`.//*[@data-icon="${icon}"]`).waitForDisplayed({ timeout: 10_000 });
});

Then('the block {string} shows the description {string}', async (title: string, description: string) => {
  await blockRow(title)
    .$(`.//p[normalize-space(.)="${description}"]`)
    .waitForDisplayed({ timeout: 10_000 });
});

Then('the block {string} shows no description', async (title: string) => {
  await blockRow(title).waitForDisplayed({ timeout: 10_000 });
  expect((await blockRow(title).$$('.//p')).length).toBe(0);
});

async function expectState(title: string, tick: boolean, cross: boolean) {
  await blockRow(title).waitForDisplayed({ timeout: 10_000 });
  await browser.waitUntil(
    async () =>
      (await stateButton('Tick', title).getAttribute('aria-pressed')) === String(tick) &&
      (await stateButton('Cross out', title).getAttribute('aria-pressed')) === String(cross),
    { timeout: 10_000, timeoutMsg: `"${title}" did not show ticked=${tick}, crossed out=${cross}` },
  );
  const struck = await browser.execute(
    (el) => getComputedStyle(el.querySelector('h4')!).textDecorationLine.includes('line-through'),
    await blockRow(title),
  );
  expect(struck).toBe(cross);
}

Then('{string} is open', (title: string) => expectState(title, false, false));
Then('{string} is ticked', (title: string) => expectState(title, true, false));
Then('{string} is crossed out', (title: string) => expectState(title, false, true));

Then('the weekend message is shown', async () => {
  await $(`//p[normalize-space(.)="${WEEKEND}"]`).waitForDisplayed({ timeout: 10_000 });
});

Then('no slots are shown', async () => {
  await $(`//p[normalize-space(.)="${WEEKEND}"]`).waitForDisplayed({ timeout: 10_000 });
  expect((await $$('section[data-slot]')).length).toBe(0);
});

// Migration 4 cleared the routine tables, so the made-up database opens on an
// empty grid: three slots and no block.
Then('the Routines checklist is empty', async () => {
  await $(`${slotSelector('Morning')} h3`).waitForDisplayed({ timeout: 10_000 });
  expect((await $$('section[data-slot] li[data-block]')).length).toBe(0);
});

// The add and edit dialog.
async function openAddDialog(slot: string) {
  await $(`${slotSelector(slot)} button[aria-label="Add block"]`).click();
  await $(DIALOG).waitForDisplayed({ timeout: 5_000 });
}

When('I open the add block dialog in the {string} slot', openAddDialog);

async function setDialogField(label: string, value: string) {
  const field = $(`${DIALOG} [aria-label="${label}"]`);
  await field.waitForDisplayed({ timeout: 5_000 });
  await field.setValue(value);
}

When('I type {string} into the block {string} field', async (value: string, label: string) => {
  await setDialogField(label, value);
});

When('I type {int} characters into the block {string} field', async (count: number, label: string) => {
  await setDialogField(label, 'x'.repeat(count));
});

Then('the block {string} field holds {int} characters', async (label: string, count: number) => {
  expect((await $(`${DIALOG} [aria-label="${label}"]`).getValue()).length).toBe(count);
});

async function pickIcon(name: string) {
  await $(`${DIALOG} button[aria-label="Pick an icon"]`).click();
  const search = $('input[aria-label="Lucide icon name"]');
  await search.waitForDisplayed({ timeout: 5_000 });
  await search.setValue(name);
  const option = $(`button[aria-label="${name}"]`);
  await option.waitForDisplayed({ timeout: 5_000 });
  await option.click();
  await $('[data-testid="icon-save"]').click();
  await $('[data-testid="icon-picker"]').waitForExist({ reverse: true, timeout: 5_000 });
}

async function saveBlock() {
  await $(`${DIALOG} button[type="submit"]`).click();
}

// The dialog closes only when the save succeeded. A refusal keeps it open with
// its message, so a caller that expects a refusal does not use this.
async function saveBlockAndClose() {
  await saveBlock();
  await $(DIALOG).waitForExist({ reverse: true, timeout: 10_000 });
}

When('I save the block', saveBlock);

When('I cancel the block', async () => {
  const dialog = await $(DIALOG);
  await dialog.$('button=Cancel').click();
  await $(DIALOG).waitForExist({ reverse: true, timeout: 5_000 });
});

Then('the add block dialog is still open', async () => {
  expect(await $(DIALOG).isDisplayed()).toBe(true);
});

async function addBlock(slot: string, title: string, icon?: string, description?: string) {
  await openAddDialog(slot);
  await setDialogField('Title', title);
  if (icon) await pickIcon(icon);
  if (description !== undefined) await setDialogField('Description', description);
  await saveBlockAndClose();
}

When('I add a block to the {string} slot with the title {string}', async (slot: string, title: string) => {
  await addBlock(slot, title);
});

When(
  'I add a block to the {string} slot with the title {string}, the icon {string} and the description {string}',
  async (slot: string, title: string, icon: string, description: string) => {
    await addBlock(slot, title, icon, description);
  },
);

async function openEditDialog(title: string) {
  await $(`button[aria-label="Edit ${title}"]`).click();
  await $(DIALOG).waitForDisplayed({ timeout: 5_000 });
}

When('I edit {string} to the title {string}', async (title: string, to: string) => {
  await openEditDialog(title);
  await setDialogField('Title', to);
  await saveBlockAndClose();
});

When(
  'I edit {string} to the title {string}, the icon {string} and the description {string}',
  async (title: string, to: string, icon: string, description: string) => {
    await openEditDialog(title);
    await setDialogField('Title', to);
    await pickIcon(icon);
    await setDialogField('Description', description);
    await saveBlockAndClose();
  },
);

When('I ask to remove {string}', async (title: string) => {
  await $(`button[aria-label="Remove ${title}"]`).click();
  await $(CONFIRM).waitForDisplayed({ timeout: 5_000 });
});

When('I confirm the removal', async () => {
  const dialog = await $(CONFIRM);
  await dialog.$('button=Remove').click();
  await $(CONFIRM).waitForExist({ reverse: true, timeout: 10_000 });
});

When('I cancel the removal', async () => {
  const dialog = await $(CONFIRM);
  await dialog.$('button=Cancel').click();
  await $(CONFIRM).waitForExist({ reverse: true, timeout: 5_000 });
});

Then('the removal confirmation names {string}', async (title: string) => {
  await expect($(CONFIRM)).toHaveText(expect.stringContaining(`Remove "${title}"?`));
});

Then('there is no {string} button', async (label: string) => {
  expect((await $$(`button[aria-label="${label}"]`)).length).toBe(0);
});

Then('the line {string} is shown', async (line: string) => {
  await $(`//p[normalize-space(.)="${line}"]`).waitForDisplayed({ timeout: 10_000 });
});
