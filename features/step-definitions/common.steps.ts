import { Given, Then, When } from '@wdio/cucumber-framework';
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

// Escape and Backspace edit a text field. They must not take the user back to
// the main menu, so the module's title and the focused field stay.
Then('Backspace and Escape in the focused field keep the module on the same screen', async () => {
  const before = await browser.execute(() => ({
    title: document.querySelector('section h1')?.textContent,
    field: document.activeElement?.tagName,
  }));
  expect(before.title).toBeTruthy();
  for (const key of ['Backspace', 'Escape']) await browser.keys(key);
  const after = await browser.execute(() => ({
    title: document.querySelector('section h1')?.textContent,
    field: document.activeElement?.tagName,
    menu: document.querySelector('nav[aria-label="Main menu"]') !== null,
  }));
  expect(after.menu).toBe(false);
  expect(after.title).toBe(before.title);
  expect(after.field).toBe(before.field);
});
