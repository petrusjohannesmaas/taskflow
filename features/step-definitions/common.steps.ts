import { Given, Then, When } from '@wdio/cucumber-framework';

// Reloading the page resets the in-memory navigation state, as a fresh start
// does, without the cost of relaunching the app. The page reloads itself:
// WebDriver's refresh command sometimes hangs in a relaunched app. The marker
// tells the old page from the new one.
Given('the app has just started', async () => {
  await browser.execute(() => {
    (window as unknown as { __taskflowOldPage?: boolean }).__taskflowOldPage = true;
    setTimeout(() => location.reload(), 0);
  });
  await browser.waitUntil(
    async () => {
      try {
        return await browser.execute(
          () =>
            !(window as unknown as { __taskflowOldPage?: boolean }).__taskflowOldPage &&
            document.querySelector('[data-testid="sub-feature"]') !== null,
        );
      } catch {
        return false; // The page is between documents.
      }
    },
    { timeout: 20_000, interval: 100, timeoutMsg: 'The Time screen did not come back after reloading' },
  );
});

When(/^I press "([^"]+)" (\d+) times?$/, async (key: string, times: string) => {
  for (let i = 0; i < Number(times); i++) {
    await browser.keys(key);
  }
});

// Escape and Backspace edit a text field. They must not leave Settings or
// change the Time screen, so the module's title, its active sub-feature and the
// focused field stay.
const screenSnapshot = () =>
  browser.execute(() => ({
    title: document.querySelector('[data-testid="sub-feature"] h1, [data-testid="settings-page"] h1')?.textContent,
    page: document.querySelector('[data-testid="settings-page"]') ? 'settings' : 'time',
    subFeature: document.querySelector('aside[data-testid="sidebar"] [aria-current="page"]')?.getAttribute('aria-label') ?? null,
    field: `${document.activeElement?.tagName} ${document.activeElement?.getAttribute('aria-label') ?? ''}`,
  }));

Then('Backspace and Escape in the focused field keep the module on the same screen', async () => {
  const before = await screenSnapshot();
  expect(before.title).toBeTruthy();
  expect(before.page === 'settings' || before.subFeature).toBeTruthy();
  for (const key of ['Backspace', 'Escape']) await browser.keys(key);
  const after = await screenSnapshot();
  expect(after).toEqual(before);
});