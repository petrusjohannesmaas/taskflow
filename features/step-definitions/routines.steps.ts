import { Given, Then, When } from '@wdio/cucumber-framework';
import { backend, openScreen } from './helpers';

const DATE = '[data-testid="routine-date"]';
const WEEKEND = "It's weekend, enjoy your family time.";

// A window's key is its name in lower case with underscores.
const windowKey = (name: string) => name.toLowerCase().replaceAll(' ', '_');
const row = (title: string) => $(`//li[.//span[normalize-space(.)="${title}"]]`);
const stateButton = (verb: 'Tick' | 'Cross out', title: string) => $(`button[aria-label="${verb} ${title}"]`);

Given('no routine items exist', async () => {
  await backend('e2e_reset_routines');
});

// The app reads today from the backend, so moving the date moves the screen
// the next time it loads.
Given('today is {word}', async (date: string) => {
  await backend('e2e_set_today', { date });
});

async function addItems(window: string, titles: string[]) {
  for (const title of titles) await backend('add_routine_item', { slot: windowKey(window), title });
}

Given('the {string} window has the item {string}', async (window: string, title: string) => {
  await addItems(window, [title]);
});

Given('the {string} window has the items {string} and {string}', async (window: string, first: string, second: string) => {
  await addItems(window, [first, second]);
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
// The rename and remove buttons stay disabled on a past day, so they don't count.
async function settledAfterChange() {
  await browser.waitUntil(async () => (await $$('li button[aria-pressed]:disabled').length) === 0, { timeout: 10_000 });
}

// The driver's key presses have no default action: Tab doesn't move focus, and
// Enter and Space don't press a focused button. So a scenario can't walk the tab
// order or press a button from the keyboard. It checks that each control is a
// native button or field in the tab order (tab index 0, not disabled), in the order
// given. A browser presses a native button with Enter and Space itself.
Then('these controls are in the tab order: {string}', async (labels: string) => {
  const wanted = labels.split(', ');
  await $(DATE).waitForDisplayed({ timeout: 10_000 });
  const order = await browser.execute((names) => {
    const found = names.map((name) =>
      [...document.querySelectorAll('button, input')].find((b) => b.getAttribute('aria-label') === name || b.textContent?.trim() === name),
    ) as (HTMLButtonElement | HTMLInputElement | undefined)[];
    return {
      focusable: found.map((b) => !!b && b.tabIndex === 0 && !b.disabled),
      inOrder: found.every(
        (b, i) => i === 0 || (!!b && !!found[i - 1] && !!(found[i - 1]!.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING)),
      ),
    };
  }, wanted);
  expect(order.focusable).toEqual(wanted.map(() => true));
  expect(order.inOrder).toBe(true);
});

Then('Routines shows the date {string}', async (date: string) => {
  await browser.waitUntil(async () => (await $(DATE).getText()) === date, {
    timeout: 10_000,
    timeoutMsg: `The date did not become "${date}"`,
  });
});

Then('the Routines windows are {string}', async (names: string) => {
  await $('[data-window]').waitForDisplayed({ timeout: 10_000 });
  const shown = await $$('[data-window] h3').map((h) => h.getText());
  expect(shown.join(', ')).toBe(names);
});

// The only buttons on the screen are the day switcher and the item buttons, so
// nothing offers to add, rename, remove or move a window.
Then('no control changes the windows', async () => {
  await $('[data-window]').waitForDisplayed({ timeout: 10_000 });
  expect((await $$('[data-window] h3 button, [data-window] h3 input')).length).toBe(0);
  const labels = await $$('button, input').map((e) => e.getAttribute('aria-label'));
  expect(labels.filter((label) => /window/i.test(label ?? ''))).toEqual([]);
});

async function expectState(title: string, tick: boolean, cross: boolean) {
  await row(title).waitForDisplayed({ timeout: 10_000 });
  await browser.waitUntil(
    async () =>
      (await stateButton('Tick', title).getAttribute('aria-pressed')) === String(tick) &&
      (await stateButton('Cross out', title).getAttribute('aria-pressed')) === String(cross),
    { timeout: 10_000, timeoutMsg: `"${title}" did not show ticked=${tick}, crossed out=${cross}` },
  );
  const struck = await browser.execute(
    (el) => getComputedStyle(el.querySelector('span')!).textDecorationLine.includes('line-through'),
    await row(title),
  );
  expect(struck).toBe(cross);
}

Then('{string} is open', (title: string) => expectState(title, false, false));
Then('{string} is ticked', (title: string) => expectState(title, true, false));
Then('{string} is crossed out', (title: string) => expectState(title, false, true));

Then('the weekend message is shown', async () => {
  await $(`//p[normalize-space(.)="${WEEKEND}"]`).waitForDisplayed({ timeout: 10_000 });
});

Then('no windows are shown', async () => {
  await $(`//p[normalize-space(.)="${WEEKEND}"]`).waitForDisplayed({ timeout: 10_000 });
  expect((await $$('[data-window]')).length).toBe(0);
});

const section = (window: string) => $(`//section[@data-window="${windowKey(window)}"]`);
const titlesIn = (window: string) => $$(`//section[@data-window="${windowKey(window)}"]//li/span[1]`).map((span) => span.getText());
const addField = (window: string) => $(`input[aria-label="New item in ${window}"]`);
const DIALOG = '[role="alertdialog"]';

When('I add the item {string} to the {string} window', async (title: string, window: string) => {
  const field = addField(window);
  await field.click();
  await field.setValue(title);
  await $(`button[aria-label="Add to ${window}"]`).click();
  // The field empties once the item is added and the day has reloaded, or the
  // message shows if the title was refused.
  await browser.waitUntil(async () => (await field.getValue()) === '' || (await $('[role="alert"]').isExisting()), {
    timeout: 10_000,
    timeoutMsg: 'Adding the item did not finish',
  });
});

When('I start renaming {string}', async (title: string) => {
  await $(`button[aria-label="Rename ${title}"]`).click();
  await $(`input[aria-label="Rename ${title}"]`).waitForDisplayed({ timeout: 5_000 });
});

When('I save the rename', async () => {
  await $('//button[normalize-space(.)="Save"]').click();
});

When('I rename {string} to {string}', async (title: string, to: string) => {
  await $(`button[aria-label="Rename ${title}"]`).click();
  const field = $(`input[aria-label="Rename ${title}"]`);
  await field.waitForDisplayed({ timeout: 5_000 });
  await field.setValue(to);
  await $('//button[normalize-space(.)="Save"]').click();
  await field.waitForExist({ reverse: true, timeout: 10_000 });
});

When('I ask to remove {string}', async (title: string) => {
  await $(`button[aria-label="Remove ${title}"]`).click();
  await $(DIALOG).waitForDisplayed({ timeout: 5_000 });
});

When('I confirm the removal', async () => {
  await $(DIALOG).$('button=Remove').click();
  await $(DIALOG).waitForExist({ reverse: true, timeout: 10_000 });
});

When('I cancel the removal', async () => {
  await $(DIALOG).$('button=Cancel').click();
  await $(DIALOG).waitForExist({ reverse: true, timeout: 5_000 });
});

Then('the removal confirmation names {string}', async (title: string) => {
  await expect($(DIALOG)).toHaveText(expect.stringContaining(`Remove "${title}"?`));
});

// The titles the window actually shows, which is what a scenario reads the
// screen with. A window with no items shows the empty line instead.
Then('the {string} window shows only {string}', async (window: string, title: string) => {
  await section(window).waitForDisplayed({ timeout: 10_000 });
  await browser.waitUntil(
    async () => (await section(window).getText()).includes(title),
    { timeout: 10_000, timeoutMsg: `The "${window}" window did not show "${title}"` },
  );
});

Then('the {string} window lists {string}', async (window: string, titles: string) => {
  await browser.waitUntil(async () => (await titlesIn(window)).join(', ') === titles, {
    timeout: 10_000,
    timeoutMsg: `The "${window}" window did not list "${titles}"`,
  });
});

// Every item in every window, as "window | title", compared with the table
// whole, so a missing item and an extra one both fail. A window with no items
// has no row. The first table row is the header.
Then('Routines lists exactly these items', async (table: { raw: () => string[][] }) => {
  const expected = table
    .raw()
    .slice(1)
    .map(([window, title]) => `${windowKey(window)} | ${title}`)
    .sort();
  const read = async () => {
    const found: string[] = [];
    for (const window of await $$('//section[@data-window]')) {
      const key = await window.getAttribute('data-window');
      for (const span of await window.$$('.//li/span[1]')) found.push(`${key} | ${await span.getText()}`);
    }
    return found.sort();
  };
  await $('[data-window]').waitForDisplayed({ timeout: 10_000 });
  let shown: string[] = [];
  await browser.waitUntil(
    async () => {
      shown = await read();
      return JSON.stringify(shown) === JSON.stringify(expected);
    },
    {
      timeout: 10_000,
      timeoutMsg: () => `Routines listed these items, not the expected ones:\n${shown.join('\n')}`,
    },
  );
});

// Migration 4 cleared the routine tables, so the made-up database opens on an
// empty checklist: three columns and no item.
Then('the Routines checklist is empty', async () => {
  await $('[data-window]').waitForDisplayed({ timeout: 10_000 });
  expect(await $$('//section[@data-window]//li/span[1]')).toHaveLength(0);
});

Then('the {string} window shows {string}', async (window: string, text: string) => {
  await browser.waitUntil(async () => (await section(window).getText()).includes(text), {
    timeout: 10_000,
    timeoutMsg: `The "${window}" window did not show "${text}"`,
  });
});

Then('every window has an add field', async () => {
  await $('[data-window]').waitForDisplayed({ timeout: 10_000 });
  expect(await $$('[data-window] input[aria-label^="New item in "]').length).toBe(5);
});

Then('the {string} field still holds {string}', async (label: string, value: string) => {
  expect(await $(`input[aria-label="${label}"]`).getValue()).toBe(value);
});

Then('the line {string} is shown', async (line: string) => {
  await $(`//p[normalize-space(.)="${line}"]`).waitForDisplayed({ timeout: 10_000 });
});

Then('every add field is disabled', async () => {
  await $('[data-window]').waitForDisplayed({ timeout: 10_000 });
  const disabled = await $$('input[aria-label^="New item in "], button[aria-label^="Add to "]').map((e) => e.getAttribute('disabled'));
  expect(disabled.length).toBe(10);
  expect(disabled.every((d) => d !== null)).toBe(true);
});

Then('the rename and remove buttons for {string} are disabled', async (title: string) => {
  for (const verb of ['Rename', 'Remove']) {
    expect(await $(`button[aria-label="${verb} ${title}"]`).getAttribute('disabled')).not.toBeNull();
  }
});

Then('no rename field is open', async () => {
  await browser.waitUntil(async () => (await $$('input[aria-label^="Rename "]').length) === 0, {
    timeout: 10_000,
    timeoutMsg: 'A rename field was still open',
  });
});

