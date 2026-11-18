import { Given, Then, When } from '@wdio/cucumber-framework';
import { backend, openSettingsTab } from './helpers';

const FIELD = 'input[aria-label="Todoist API key"]';
const button = (name: string) => $(`//button[normalize-space(.)="${name}"]`);

Given('no Todoist key is saved', async () => {
  await backend('remove_todoist_key');
});

When('I open Settings, API Keys', async () => {
  await openSettingsTab('unique');
  await $('//h3[.="Todoist API key"]').waitForDisplayed({ timeout: 5_000 });
});

When('I type the dummy key {string} into the Todoist key field', async (key: string) => {
  const field = $(FIELD);
  await field.waitForDisplayed({ timeout: 5_000 });
  await field.click();
  await field.setValue(key);
});

When('I click the Save button', async () => {
  await button('Save').click();
});

When('I click the Remove button', async () => {
  await button('Remove').click();
});

Then('the Todoist key field is empty and Save is disabled', async () => {
  await $(FIELD).waitForDisplayed({ timeout: 5_000 });
  await expect($(FIELD)).toHaveValue('');
  await expect(button('Save')).toBeDisabled();
});

Then('the Todoist key shows {string} with a Remove button', async (text: string) => {
  await $(`//p[.="${text}"]`).waitForDisplayed({ timeout: 5_000 });
  await expect(button('Remove')).toBeDisplayed();
  await expect($(FIELD)).not.toExist();
});

Then('the dummy key {string} is nowhere on the screen', async (key: string) => {
  const page = await browser.execute(() => document.body.innerHTML);
  expect(page).not.toContain(key);
});
