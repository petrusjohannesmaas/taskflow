import { Given, When } from '@wdio/cucumber-framework';
import { menuItem } from './helpers';
import { expectingExit } from './app';

// Reloading the page resets the in-memory navigation state, as a fresh start
// does, without the cost of relaunching the app. The page reloads itself:
// WebDriver's refresh command sometimes hangs in a relaunched app. The marker
// tells the old page from the new one.
Given('the app has just started', async () => {
  await browser.execute(() => {
    (window as unknown as { __knipmesOldPage?: boolean }).__knipmesOldPage = true;
    setTimeout(() => location.reload(), 0);
  });
  await browser.waitUntil(
    async () => {
      try {
        return await browser.execute(
          () =>
            !(window as unknown as { __knipmesOldPage?: boolean }).__knipmesOldPage &&
            document.querySelector('nav[aria-label="Main menu"]') !== null,
        );
      } catch {
        return false; // The page is between documents.
      }
    },
    { timeout: 20_000, interval: 100, timeoutMsg: 'The main menu did not come back after reloading' },
  );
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
