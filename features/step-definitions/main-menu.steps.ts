import { Then } from '@wdio/cucumber-framework';
import { box, MENU, resolveColour, viewport } from './helpers';
import { waitForAppToClose } from './app';

Then('the main menu panel lists {string}', async (list: string) => {
  const names = await browser.execute(
    (menu) => [...document.querySelectorAll(`${menu} button`)].map((b) => b.textContent?.trim()),
    MENU,
  );
  expect(names).toEqual(list.split(', '));
});

Then('every menu item has its own icon', async () => {
  const icons = await browser.execute((menu) =>
    [...document.querySelectorAll(`${menu} button`)].map(
      (button) => [...(button.querySelector('svg')?.classList ?? [])].find((c) => c.startsWith('lucide-')) ?? '',
    ),
  MENU);
  expect(icons.every(Boolean)).toBe(true);
  expect(new Set(icons).size).toBe(icons.length);
});

Then('the Knipmes wordmark is at the top of the panel', async () => {
  const wordmark = await box(`${MENU} svg[aria-label="Knipmes"]`);
  const firstItem = await box(`${MENU} button`);
  const panel = await box(MENU);
  expect(wordmark.height).toBeGreaterThan(0);
  expect(wordmark.top - panel.top).toBeLessThan(80);
  expect(wordmark.bottom).toBeLessThan(firstItem.top);
});

Then('the hero image fills the area to the right of the panel', async () => {
  const panel = await box(MENU);
  const hero = await box('[data-testid="hero"]');
  const view = await viewport();
  const loaded = await browser.execute(() => {
    const img = document.querySelector<HTMLImageElement>('[data-testid="hero"]')!;
    return img.complete && img.naturalWidth > 0;
  });
  expect(loaded).toBe(true);
  expect(Math.round(hero.left)).toBe(Math.round(panel.right));
  expect(Math.round(hero.right)).toBe(view.width);
  expect(Math.round(hero.height)).toBe(view.height);
});

Then('the bottom left shows the version {string}', async (version: string) => {
  const text = await $(`${MENU} p`);
  await expect(text).toHaveText(version);
  const where = await box(`${MENU} p`);
  const view = await viewport();
  expect(where.left).toBeLessThan(80);
  expect(view.height - where.bottom).toBeLessThan(60);
});

Then('the bottom right shows the key hint {string}', async (hint: string) => {
  const where = await browser.execute((text) => {
    const el = [...document.querySelectorAll('p')].find((p) => p.textContent?.trim() === text);
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { right: window.innerWidth - r.right, bottom: window.innerHeight - r.bottom };
  }, hint);
  expect(where).not.toBeNull();
  expect(where!.right).toBeLessThan(60);
  expect(where!.bottom).toBeLessThan(60);
});

Then('{string} is the selected menu item', async (name: string) => {
  const selected = await $(`${MENU} button[aria-current="true"]`);
  await expect(selected).toHaveText(name);
});

Then('the selected menu item is larger than the others', async () => {
  const sizes = await browser.execute((menu) =>
    [...document.querySelectorAll(`${menu} button`)].map((b) => ({
      selected: b.getAttribute('aria-current') === 'true',
      size: parseFloat(getComputedStyle(b).fontSize),
    })),
  MENU);
  const selected = sizes.find((s) => s.selected)!.size;
  for (const other of sizes.filter((s) => !s.selected)) {
    expect(selected).toBeGreaterThan(other.size);
  }
});

Then("the selected menu item's icon is in the accent colour", async () => {
  const accent = await resolveColour('var(--accent-color)');
  const icon = await browser.execute(
    (menu) => getComputedStyle(document.querySelector(`${menu} button[aria-current="true"] svg`)!).color,
    MENU,
  );
  expect(icon).toBe(accent);
});

Then('the other menu items are muted', async () => {
  const dim = await resolveColour('var(--dim-fg-color)');
  const colours = await browser.execute(
    (menu) =>
      [...document.querySelectorAll(`${menu} button:not([aria-current])`)].map((b) => [
        getComputedStyle(b).color,
        getComputedStyle(b.querySelector('svg')!).color,
      ]),
    MENU,
  );
  for (const [text, icon] of colours) {
    expect(text).toBe(dim);
    expect(icon).toBe(dim);
  }
});

Then('the app closes with no confirmation', async () => {
  // Nothing else is clicked or pressed, so a dialog would keep the app open.
  await waitForAppToClose();
});
