import { Given, Then, When } from '@wdio/cucumber-framework';
import { backend, menuItem, MENU } from './helpers';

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
  if (await $('button[aria-label="Back"]').isExisting()) await $('button[aria-label="Back"]').click();
  await $(MENU).waitForDisplayed({ timeout: 5_000 });
  await (await menuItem('Time')).click();
  await $('nav[aria-label="Sub-features"] button[aria-label="Routines"]').click();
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

// A change reloads the day, and the buttons are disabled until it has.
async function settledAfterChange() {
  await browser.waitUntil(async () => (await $$('li button:disabled').length) === 0, { timeout: 10_000 });
}

// The driver's key presses have no default action: Tab doesn't move focus, and
// Enter and Space don't press a focused button. So a scenario can't walk the tab
// order or press a button from the keyboard. It checks that each control is a
// native button in the tab order (tab index 0, not disabled), in the order
// given. A browser presses a native button with Enter and Space itself.
Then('these controls are in the tab order: {string}', async (labels: string) => {
  const wanted = labels.split(', ');
  await $(DATE).waitForDisplayed({ timeout: 10_000 });
  const order = await browser.execute((names) => {
    const found = names.map((name) =>
      [...document.querySelectorAll('button')].find((b) => b.getAttribute('aria-label') === name || b.textContent?.trim() === name),
    );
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
