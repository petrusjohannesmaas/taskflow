import { Then, When } from '@wdio/cucumber-framework';
import { box, openScreen, PILL, pillButton, resolveColour, settle, thePill, viewport } from './helpers';
import { restartApp } from './app';

const TITLE = 'section h1';
const GEAR = `${PILL} button[aria-label="Settings"]`;

async function screenIs(title: string, subFeature: string) {
  // The outgoing screen fades out over 150 ms, so it waits for it to go.
  await thePill();
  await expect($(TITLE)).toHaveText(title);
  await expect($('[data-testid="sub-feature"]')).toHaveAttribute('data-sub-feature', idOf(subFeature));
}

// The sub-feature ids are the names in lower case with dashes.
const idOf = (name: string) => name.toLowerCase().replaceAll(' ', '-');

Then('the {string} screen is open on {string}', async (title: string, subFeature: string) => {
  await screenIs(title, subFeature);
});

Then('the {string} screen is still open on {string}', async (title: string, subFeature: string) => {
  await screenIs(title, subFeature);
});

Then('there is no main menu, hero image or Back button', async () => {
  await thePill();
  expect(await $('nav[aria-label="Main menu"]').isExisting()).toBe(false);
  await expect($('[data-testid="hero"]')).not.toExist();
  await expect($('button[aria-label="Back"]')).not.toExist();
});

Then('there is no Back button', async () => {
  await expect($('button[aria-label="Back"]')).not.toExist();
});

Then('{string} is the active sub-feature', async (name: string) => {
  await expect($(`${PILL} button[aria-current="true"]`)).toHaveAttribute('aria-label', name);
});

Then('the pill lists {string}', async (list: string) => {
  await thePill();
  await settle();
  const names = await browser.execute(
    (pill) => [...document.querySelectorAll(`${pill} button`)].map((b) => b.getAttribute('aria-label')),
    PILL,
  );
  expect(names).toEqual(list.split(', '));
});

Then('the pill is on the right edge, centred vertically', async () => {
  await thePill();
  await settle();
  const pill = await box(PILL);
  const view = await viewport();
  expect(view.width - pill.right).toBeLessThan(40);
  expect(pill.width).toBeLessThan(80);
  expect(Math.abs((pill.top + pill.bottom) / 2 - view.height / 2)).toBeLessThan(2);
});

Then('the active pill button is in the accent colour', async () => {
  const background = await browser.execute(
    (pill) => getComputedStyle(document.querySelector(`${pill} button[aria-current="true"]`)!).backgroundColor,
    PILL,
  );
  expect(background).toBe(await resolveColour('var(--accent-bg-color)'));
});

When('I hover over the {string} pill button', async (name: string) => {
  await (await pillButton(name)).moveTo();
});

When('I click the {string} pill button', async (name: string) => {
  await (await pillButton(name)).click();
});

Then('a tooltip shows {string}', async (text: string) => {
  const tooltip = $('[role="tooltip"]');
  await expect(tooltip).toBeDisplayed();
  await expect(tooltip).toHaveText(text);
});

// Up and Down move the DOM focus onto the gear, so it is the element a key
// press reaches.
Then('the gear is focused', async () => {
  await expect($(GEAR)).toBeFocused();
});

Then('the gear is not focused', async () => {
  const focused = await browser.execute(() => document.activeElement?.getAttribute('aria-label'));
  expect(focused).not.toBe('Settings');
});

// The driver's key presses have no default action: Enter and Space do not press
// a focused button. So a scenario checks the gear is a native button in the tab
// order and clicks it, which is what a browser's Enter does.
Then('the gear is a native button in the tab order', async () => {
  await expect($(GEAR)).toHaveAttribute('type', 'button');
  const focusable = await browser.execute(
    (gearSelector) => {
      const gear = document.querySelector(gearSelector) as HTMLButtonElement;
      return gear.tagName === 'BUTTON' && gear.tabIndex === 0 && !gear.disabled;
    },
    GEAR,
  );
  expect(focusable).toBe(true);
});

When('I click the gear', async () => {
  await $(GEAR).click();
});

When('I open Settings', async () => {
  await openScreen('Settings');
  await thePill();
});

When('I click the back button', async () => {
  await $('button[aria-label="Back"]').click();
});

Then('a back button is in the top left', async () => {
  await settle();
  const back = await box('button[aria-label="Back"]');
  expect(back.left).toBeLessThan(60);
  expect(back.top).toBeLessThan(60);
});

Then('the title {string} is in the top right', async (title: string) => {
  await expect($(TITLE)).toHaveText(title);
  await settle();
  const where = await box(TITLE);
  const view = await viewport();
  expect(view.width - where.right).toBeLessThan(60);
  expect(where.top).toBeLessThan(60);
});

Then('no control offers to quit the app', async () => {
  const labels = await browser.execute(() =>
    [...document.querySelectorAll('button')].map(
      (b) => `${b.getAttribute('aria-label') ?? ''} ${b.textContent ?? ''}`,
    ),
  );
  expect(labels.filter((label: string) => /quit|exit/i.test(label))).toEqual([]);
});

When('the app restarts', async () => {
  await restartApp();
});