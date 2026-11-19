import { Given, Then, When } from '@wdio/cucumber-framework';
import { join } from 'node:path';
import { openScreen, openSettingsTab, settle, typeInto } from './helpers';

const SETTINGS = '[data-testid="profile-settings"]';
const CARD = '[data-testid="profile-card"]';

// The header, and with it the profile menu, is on Home only.
When('I open the Home page', async () => {
  await openScreen('Tasks');
});

When('I open Settings, Profile', async () => {
  await openSettingsTab('profile');
  await $(SETTINGS).waitForDisplayed({ timeout: 10_000 });
});

// The profile menu's card renders in a portal, so it is looked up from the
// document, not from the header.
When('I open the profile menu', async () => {
  await $('[data-testid="profile-menu"]').click();
  await $(CARD).waitForDisplayed({ timeout: 5_000 });
});

When(/^I set the profile name to "([^"]+)"$/, async (name: string) => {
  await typeInto($(`${SETTINGS} [data-testid="profile-name"]`), name);
});

When(/^I set the profile subtitle to "([^"]+)"$/, async (subtitle: string) => {
  await typeInto($(`${SETTINGS} [data-testid="profile-subtitle"]`), subtitle);
});

async function choosePicture(path: string) {
  await browser.execute((wanted) => {
    window.__taskflowImagePath = wanted;
  }, path);
  await $('[data-testid="profile-choose-photo"]').click();
  await $('[data-testid="image-cropper"]').waitForDisplayed({ timeout: 15_000 });
  await settle();
}

When('I choose the test picture for the profile', async () => {
  await choosePicture(join(process.cwd(), 'features/fixtures/profile-photo.png'));
});

When('I remove the picture', async () => {
  await $('[data-testid="profile-remove-photo"]').click();
});

async function saveProfile() {
  await $('[data-testid="profile-save"]').click();
  await $('[data-testid="profile-saved"]').waitForDisplayed({ timeout: 15_000 });
  await settle();
}

When('I save the profile', async () => {
  await saveProfile();
});

Given(/^I saved "([^"]+)" as the profile picture$/, async (file: string) => {
  await openSettingsTab('profile');
  await $(SETTINGS).waitForDisplayed({ timeout: 10_000 });
  await choosePicture(join(process.cwd(), 'features/fixtures', file));
  await saveProfile();
});

When('I open the profile settings from the card', async () => {
  await $('[data-testid="profile-edit"]').click();
  await $('[data-testid="settings-page"]').waitForDisplayed({ timeout: 5_000 });
  await $(SETTINGS).waitForDisplayed({ timeout: 10_000 });
});

Then('the Profile settings are open', async () => {
  expect(await $(SETTINGS).isDisplayed()).toBe(true);
  expect(await $('[data-testid="settings-tab-profile"]').getAttribute('aria-current')).toBe('page');
});

Then(/^the profile card shows the name "([^"]+)"$/, async (name: string) => {
  await browser.waitUntil(
    async () => (await (await $(`${CARD} [data-testid="profile-name"]`)).getText()).trim() === name,
    { timeout: 10_000, timeoutMsg: `The card name did not become ${name}` },
  );
});

Then(/^the profile card shows the subtitle "([^"]+)"$/, async (subtitle: string) => {
  await browser.waitUntil(
    async () => (await (await $(`${CARD} [data-testid="profile-subtitle"]`)).getText()).trim() === subtitle,
    { timeout: 10_000, timeoutMsg: `The card subtitle did not become ${subtitle}` },
  );
});

// A picture is on show once the webview has decoded it, which a data URL does
// on its own.
async function pictureShown(selector: string): Promise<boolean> {
  return browser.execute((sel) => {
    const photo = document.querySelector<HTMLImageElement>(sel);
    return Boolean(photo && photo.naturalWidth > 0);
  }, selector);
}

Then('the Profile settings show the picture', async () => {
  await browser.waitUntil(() => pictureShown('[data-testid="profile-photo-preview"]'), {
    timeout: 15_000,
    timeoutMsg: 'The Profile section did not show the picture',
  });
});

Then('the profile card shows the picture', async () => {
  await browser.waitUntil(() => pictureShown(`${CARD} [data-testid="profile-photo"]`), {
    timeout: 15_000,
    timeoutMsg: 'The profile card did not show the picture',
  });
});

Then('the Profile settings show the empty avatar', async () => {
  await browser.waitUntil(
    async () => (await $('[data-testid="profile-photo-empty"]')).isDisplayed(),
    { timeout: 10_000, timeoutMsg: 'The Profile section did not show the empty avatar' },
  );
});

Then('the profile card shows the empty avatar', async () => {
  await browser.waitUntil(
    () =>
      browser.execute((card) => {
        const photo = document.querySelector(`${card} [data-testid="profile-photo"]`);
        const initials = document.querySelector(`${card} [data-testid="profile-initials"]`);
        return Boolean(initials && !photo);
      }, CARD),
    { timeout: 10_000, timeoutMsg: 'The profile card did not show the empty avatar' },
  );
});
