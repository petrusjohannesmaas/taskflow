import { Then, When } from '@wdio/cucumber-framework';
import { box, resolveColour, settle, viewport } from './helpers';

const PILL = 'nav[aria-label="Sub-features"]';
const pillButton = (name: string) => $(`${PILL} button[aria-label="${name}"]`);

Then('the pill lists {string}', async (list: string) => {
  await $(PILL).waitForDisplayed({ timeout: 5_000 });
  const names = await browser.execute(
    (pill) => [...document.querySelectorAll(`${pill} button`)].map((b) => b.getAttribute('aria-label')),
    PILL,
  );
  expect(names).toEqual(list.split(', '));
});

Then('{string} is the active sub-feature', async (name: string) => {
  await expect($(`${PILL} button[aria-current="true"]`)).toHaveAttribute('aria-label', name);
});

Then('the main area shows the empty state for {string}', async (name: string) => {
  await expect($('[data-testid="sub-feature"] h2')).toHaveText(name);
});

Then('the pill is on the right edge, centred vertically', async () => {
  await $(PILL).waitForDisplayed({ timeout: 5_000 });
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
