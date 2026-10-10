import { Then, When } from '@wdio/cucumber-framework';
import { box, MENU, resolveColour, settle, viewport } from './helpers';
import { restartApp } from './app';

const TITLE = 'section h1';

Then('the {string} module screen is open', async (title: string) => {
  // The menu fades out over 150 ms, so wait for it to leave.
  await $(MENU).waitForExist({ reverse: true, timeout: 5_000 });
  await expect($(TITLE)).toHaveText(title);
});

Then("the screen has the theme's background colour and no hero image", async () => {
  await $(MENU).waitForExist({ reverse: true, timeout: 5_000 });
  const background = await browser.execute(() => getComputedStyle(document.querySelector('section')!).backgroundColor);
  expect(background).toBe(await resolveColour('var(--window-bg-color)'));
  await expect($('[data-testid="hero"]')).not.toExist();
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

When('I click the back button', async () => {
  await $('button[aria-label="Back"]').click();
});

Then('the main menu is showing', async () => {
  await $(MENU).waitForDisplayed({ timeout: 5_000 });
  await $(TITLE).waitForExist({ reverse: true, timeout: 5_000 });
});

When('the app restarts', async () => {
  await restartApp();
});
