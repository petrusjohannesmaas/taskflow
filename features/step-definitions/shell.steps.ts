import { Then, When } from '@wdio/cucumber-framework';
import { box, openScreen, PILL, pillButton, resolveColour, settle, thePill, viewport } from './helpers';
import { restartApp } from './app';

const TITLE = 'section h1';
const SETTINGS_PAGE = '[data-testid="settings-page"]';

async function timeScreen(subFeature: string) {
  // The outgoing screen fades out over 150 ms, so it waits for it to go.
  await thePill();
  await expect($(TITLE)).toHaveText(subFeature);
  await expect($('[data-testid="sub-feature"]')).toHaveAttribute('data-sub-feature', idOf(subFeature));
}

async function settingsScreen() {
  await settle();
  await $(SETTINGS_PAGE).waitForDisplayed({ timeout: 5_000 });
  await expect($(`${SETTINGS_PAGE} h1`)).toHaveText('Settings');
}

// The sub-feature ids are the names in lower case with dashes.
const idOf = (name: string) => name.toLowerCase().replaceAll(' ', '-');

Then('the {string} screen is open on {string}', async (title: string, subFeature: string) => {
  if (title === 'Settings') await settingsScreen();
  else await timeScreen(subFeature);
});

Then('the {string} screen is still open on {string}', async (title: string, subFeature: string) => {
  if (title === 'Settings') await settingsScreen();
  else await timeScreen(subFeature);
});

Then('the "Settings" screen is open', async () => {
  await settingsScreen();
});

Then('the "Settings" screen is still open', async () => {
  await settingsScreen();
});

Then('the logo is in the top left', async () => {
  const logo = await box('[data-testid="logo"]');
  expect(logo.left).toBeLessThan(60);
  expect(logo.top).toBeLessThan(60);
});

Then('the logo mark is {int} px high and the wordmark is {int} px high', async (markHeight: number, wordmarkHeight: number) => {
  await settle();
  const mark = await box('[data-testid="logo"] img');
  const wordmark = await box('[data-testid="logo"] svg');
  expect(Math.abs(mark.height - markHeight)).toBeLessThanOrEqual(1);
  expect(Math.abs(wordmark.height - wordmarkHeight)).toBeLessThanOrEqual(1);
});

Then('the Settings button is in the top right', async () => {
  const button = await box('button[aria-label="Settings"]');
  const view = await viewport();
  expect(view.width - button.right).toBeLessThan(60);
  expect(button.top).toBeLessThan(60);
});

Then('the title is centred in the top bar', async () => {
  await settle();
  const title = await box('header h1');
  const view = await viewport();
  expect(Math.abs((title.left + title.right) / 2 - view.width / 2)).toBeLessThanOrEqual(2);
});

Then('the title is 20px and weight 600', async () => {
  const style = await browser.execute(() => {
    const computed = getComputedStyle(document.querySelector('header h1')!);
    return { size: computed.fontSize, weight: computed.fontWeight };
  });
  expect(style.size).toBe('20px');
  expect(style.weight).toBe('600');
});

Then('the page has one level-1 heading {string}', async (name: string) => {
  await settle();
  const headings = await browser.execute(() =>
    [...document.querySelectorAll('h1')].map((h) => h.textContent?.trim()),
  );
  expect(headings).toEqual([name]);
});

Then('no other heading reads {string}', async (name: string) => {
  const copies = await browser.execute(
    (text) => [...document.querySelectorAll('h1, h2, h3, h4, h5, h6')].filter((h) => h.textContent?.trim() === text).length,
    name,
  );
  expect(copies).toBe(1);
});

Then('the header shows the logo and a Settings button', async () => {
  await expect($('[data-testid="logo"]')).toBeDisplayed();
  const button = $('button[aria-label="Settings"]');
  await expect(button).toBeDisplayed();
  expect(await button.$('svg').isExisting()).toBe(true);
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

Then('there is no pill', async () => {
  await settle();
  expect(await $(PILL).isExisting()).toBe(false);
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
  expect(background).toBe(await resolveColour('var(--accent-bg)'));
});

When('I hover over the {string} pill button', async (name: string) => {
  // The embedded driver sends synthetic MouseEvents, which do not produce the
  // pointer events the shadcn Tooltip listens for. Send those from the page, as
  // the drag steps do.
  await browser.execute((selector) => {
    const button = document.querySelector(selector);
    if (!button) throw new Error(`no element for ${selector}`);
    button.dispatchEvent(new PointerEvent('pointerenter', { bubbles: false, pointerType: 'mouse' }));
    button.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, pointerType: 'mouse' }));
  }, `${PILL} button[aria-label="${name}"]`);
});

When('I click the {string} pill button', async (name: string) => {
  await (await pillButton(name)).click();
});

Then('a tooltip shows {string}', async (text: string) => {
  const tooltip = $('[role="tooltip"]');
  await tooltip.waitForDisplayed({ timeout: 5_000 });
  await expect(tooltip).toHaveText(text);
});

When('I open Settings', async () => {
  await openScreen('Settings');
});

When('I click the back button', async () => {
  await $('button[aria-label="Back"]').click();
});

Then('a back button is in the top right', async () => {
  await settle();
  const back = await box('button[aria-label="Back"]');
  const view = await viewport();
  expect(view.width - back.right).toBeLessThan(60);
  expect(back.top).toBeLessThan(60);
});

Then('the Settings page shows the subheadings {string}', async (list: string) => {
  await settle();
  const headings = await browser.execute(() =>
    [...document.querySelectorAll('[data-testid="settings-page"] h3')].map((h) => h.textContent?.trim()),
  );
  expect(headings).toEqual(list.split(', '));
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
