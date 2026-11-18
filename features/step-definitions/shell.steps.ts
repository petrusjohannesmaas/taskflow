import { Then, When } from '@wdio/cucumber-framework';
import { box, openInSidebar, openScreen, settle, SIDEBAR, sidebarButton, sidebarLabel, theScreen } from './helpers';
import { restartApp } from './app';

const SETTINGS_PAGE = '[data-testid="settings-page"]';

// The sub-feature ids are the names in lower case with dashes.
const idOf = (name: string) => name.toLowerCase().replaceAll(' ', '-');

// Tasks is Home, so its heading reads "Home".
async function timeScreen(subFeature: string) {
  await theScreen();
  await expect($('[data-testid="sub-feature"] h1')).toHaveText(sidebarLabel(subFeature));
  await expect($('[data-testid="sub-feature"]')).toHaveAttribute('data-sub-feature', idOf(subFeature));
}

async function settingsScreen() {
  await settle();
  await theScreen();
  await $(SETTINGS_PAGE).waitForDisplayed({ timeout: 5_000 });
  await expect($(`${SETTINGS_PAGE} h1`)).toHaveText('Settings');
}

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

Then('the Home header shows the add task button, the theme toggle and the profile menu', async () => {
  const header = '[data-testid="home-header"]';
  await expect($(`${header} [data-testid="add-task"]`)).toBeDisplayed();
  await expect($(`${header} [data-testid="theme-toggle"]`)).toBeDisplayed();
  await expect($(`${header} [data-testid="profile-menu"]`)).toBeDisplayed();
});

Then('the logo is in the top left', async () => {
  const logo = await box(`${SIDEBAR} [data-testid="sidebar-logo"]`);
  expect(logo.left).toBeLessThan(60);
  expect(logo.top).toBeLessThan(60);
});

Then('the sidebar lists {string}', async (list: string) => {
  const names = await browser.execute(
    (sidebar) => [...document.querySelectorAll(`${sidebar} button`)].map((b) => b.getAttribute('aria-label')),
    SIDEBAR,
  );
  expect(names).toEqual(list.split(', '));
});

Then('Log out is disabled', async () => {
  await expect($(`${SIDEBAR} [data-testid="sidebar-logout"]`)).toHaveAttribute('aria-disabled', 'true');
});

Then('{string} is marked in the sidebar', async (name: string) => {
  expect(await openInSidebar()).toBe(sidebarLabel(name));
});

When('I hover over the {string} sidebar button', async (name: string) => {
  // The embedded driver sends synthetic MouseEvents, which do not produce the
  // pointer events the bits-ui Tooltip listens for. Send those from the page,
  // as the drag steps do.
  await browser.execute((selector) => {
    const button = document.querySelector(selector);
    if (!button) throw new Error(`no element for ${selector}`);
    button.dispatchEvent(new PointerEvent('pointerenter', { bubbles: false, pointerType: 'mouse' }));
    button.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, pointerType: 'mouse' }));
  }, `${SIDEBAR} button[aria-label="${sidebarLabel(name)}"]`);
});

When('I click the {string} sidebar button', async (name: string) => {
  await (await sidebarButton(name)).click();
});

Then('a tooltip shows {string}', async (text: string) => {
  const tooltip = $('[role="tooltip"]');
  await tooltip.waitForDisplayed({ timeout: 5_000 });
  await expect(tooltip).toHaveText(text);
});

When('I open Settings', async () => {
  await openScreen('Settings');
});

Then('the Settings tabs are {string}', async (list: string) => {
  const tabs = await browser.execute(() =>
    [...document.querySelectorAll('nav[aria-label="Settings sections"] button')].map((b) => b.textContent?.trim()),
  );
  expect(tabs).toEqual(list.split(', '));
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

Then('no control offers to quit the app', async () => {
  const labels = await browser.execute(() =>
    [...document.querySelectorAll('button')].map(
      (b) => `${b.getAttribute('aria-label') ?? ''} ${b.textContent ?? ''}`,
    ),
  );
  expect(labels.filter((label: string) => /quit|exit/i.test(label))).toEqual([]);
});

When('the app restarts', { timeout: 120_000 }, async () => {
  await restartApp();
});
