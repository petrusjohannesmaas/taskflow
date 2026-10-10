import { Given, When } from '@wdio/cucumber-framework';
import { menuItem } from './helpers';
import { expectingExit } from './app';

// Reloading the page resets the in-memory navigation state, as a fresh start
// does, without the cost of relaunching the app.
Given('the app has just started', async () => {
  await browser.refresh();
  await $('nav[aria-label="Main menu"]').waitForDisplayed({ timeout: 20_000 });
});

// Keys and clicks may close the app (Quit), so they tolerate the session
// ending mid-request once the app has really closed.
When(/^I press "([^"]+)" (\d+) times?$/, async (key: string, times: string) => {
  for (let i = 0; i < Number(times); i++) {
    await expectingExit(() => browser.keys(key));
  }
});

When('I hover over {string}', async (name: string) => {
  await (await menuItem(name)).moveTo();
});

When('I click {string}', async (name: string) => {
  const item = await menuItem(name);
  await expectingExit(() => item.click());
});
