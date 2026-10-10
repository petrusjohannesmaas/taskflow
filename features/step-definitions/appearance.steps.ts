import { Given, Then, When } from '@wdio/cucumber-framework';
import { menuItem, resolveColour, settle } from './helpers';

const THEMES = '[role="group"][aria-labelledby="theme-label"]';
const ACCENTS = '[role="group"][aria-labelledby="accent-label"]';
const PILL_ACTIVE = 'nav[aria-label="Sub-features"] button[aria-current="true"]';

// The store plugin keeps a loaded store in memory, so deleting the file isn't
// enough. Clear it through the real backend, as the app would.
Given('no settings are saved', async () => {
  await browser.tauri.execute(async ({ core }) => {
    const rid = await core.invoke('plugin:store|load', { path: 'settings.e2e.json', options: { autoSave: false } });
    await core.invoke('plugin:store|clear', { rid });
    await core.invoke('plugin:store|save', { rid });
  });
});

When('I open Settings, Appearance', async () => {
  await (await menuItem('Settings')).click();
  await $(THEMES).waitForDisplayed({ timeout: 5_000 });
});

// A choice is complete once the backend store holds it. A person can't quit
// within the milliseconds a save takes, but a test can.
async function waitUntilSaved(key: 'theme' | 'accent', value: string) {
  await browser.waitUntil(
    async () => {
      const [saved] = (await browser.tauri.execute(
        async ({ core }, k) => {
          const rid = await core.invoke('plugin:store|load', { path: 'settings.e2e.json', options: { autoSave: false } });
          return core.invoke('plugin:store|get', { rid, key: k });
        },
        key,
      )) as [unknown, boolean];
      return saved === value;
    },
    { timeout: 5_000, timeoutMsg: `The ${key} "${value}" was not saved` },
  );
}

When('I choose the {string} theme', async (name: string) => {
  let found = false;
  for (const button of await $$(`${THEMES} button`)) {
    if ((await button.getText()).trim() === name) {
      await button.click();
      found = true;
      break;
    }
  }
  if (!found) throw new Error(`No theme button named "${name}"`);
  await waitUntilSaved('theme', name.toLowerCase());
});

When('I choose the {string} accent', async (name: string) => {
  await $(`${ACCENTS} button[aria-label="${name}"]`).click();
  await waitUntilSaved('accent', name.toLowerCase());
});

Then('the app uses the {string} theme', async (name: string) => {
  const theme = await browser.execute(() => document.documentElement.dataset.theme);
  expect(theme).toBe(name.toLowerCase());
});

Then('the accent colour is {string}', async (hex: string) => {
  const accent = await browser.execute(() =>
    document.documentElement.style.getPropertyValue('--accent-bg-color').trim(),
  );
  expect(accent).toBe(hex);
});

Then('the theme selector offers {string} with {string} chosen', async (list: string, chosen: string) => {
  const buttons = await browser.execute(
    (sel) =>
      [...document.querySelectorAll(`${sel} button`)].map((b) => [b.textContent?.trim(), b.getAttribute('aria-pressed')]),
    THEMES,
  );
  expect(buttons.map(([name]) => name)).toEqual(list.split(', '));
  expect(buttons.filter(([, pressed]) => pressed === 'true').map(([name]) => name)).toEqual([chosen]);
});

Then('the accent swatches are {string} with {string} chosen', async (list: string, chosen: string) => {
  const swatches = await browser.execute(
    (sel) =>
      [...document.querySelectorAll(`${sel} button`)].map((b) => [b.getAttribute('aria-label'), b.getAttribute('aria-pressed')]),
    ACCENTS,
  );
  expect(swatches.map(([name]) => name)).toEqual(list.split(', '));
  expect(swatches.filter(([, pressed]) => pressed === 'true').map(([name]) => name)).toEqual([chosen]);
});

Then("the screen background is libadwaita's light window colour", async () => {
  const background = await browser.execute(() => getComputedStyle(document.querySelector('section')!).backgroundColor);
  expect(background).toBe('rgb(250, 250, 251)');
});

Then('the active pill button and the chosen theme button use the accent colour', async () => {
  // The pill button fades between colours over 150 ms.
  await settle();
  const accent = await resolveColour('var(--accent-bg-color)');
  const [pill, theme] = await browser.execute(
    (pillSel, themeSel) => [
      getComputedStyle(document.querySelector(pillSel)!).backgroundColor,
      getComputedStyle(document.querySelector(`${themeSel} button[aria-pressed="true"]`)!).backgroundColor,
    ],
    PILL_ACTIVE,
    THEMES,
  );
  expect(pill).toBe(accent);
  expect(theme).toBe(accent);
});

Then('a focus ring uses the accent colour', async () => {
  await browser.keys('Tab');
  const ring = await browser.execute(() => {
    const style = getComputedStyle(document.activeElement!);
    return { colour: style.outlineColor, style: style.outlineStyle };
  });
  expect(ring.style).toBe('solid');
  // Compared against --accent-bg-color, the accent the user picked, so this
  // fails if the ring is drawn in the clamped text-contrast variant.
  expect(ring.colour).toBe(await resolveColour('var(--accent-bg-color)'));
});
