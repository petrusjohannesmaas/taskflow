import { Given, Then, When } from '@wdio/cucumber-framework';
import { menuItem, MENU, setValue, typeInto } from './helpers';
import { createInboxTask, findInboxTask, inboxTasks, localDue } from './todoist';

const TITLE = 'input[aria-label="Title"]';
const NO_KEY_PROMPT = '//p[contains(., "Settings, API Keys")]';
const TITLE_XPATH = '//input[@aria-label="Title"]';
const row = (title: string) => $(`//li[.//p[normalize-space(.)="${title}"]]`);
const button = (name: string) => $(`//button[normalize-space(.)="${name}"]`);

// Clicks a button of a task's row. The list loads a moment after the screen
// opens, so this waits for the row first.
async function clickInRow(title: string, buttonLabel: string) {
  const item = row(title);
  await item.waitForDisplayed({ timeout: 10_000 });
  await item.$(`button[aria-label="${buttonLabel}"]`).click();
}

// Clears a native date input. In WebKit, setting its value to '' from a script
// leaves it failing validation, so the form won't submit. Setting valueAsDate
// to null as well leaves it valid, like a person deleting each segment. The
// driver's key presses don't reach the segments, so the keyboard can't do it.
async function clearDate(selector: ReturnType<typeof $>) {
  const element = await selector;
  await element.waitForDisplayed({ timeout: 5_000 });
  await browser.execute((el) => {
    const input = el as unknown as HTMLInputElement;
    input.value = '';
    input.valueAsDate = null;
    input.dispatchEvent(new Event('input', { bubbles: true }));
  }, element);
}

// Types the date and time of a task form. An empty time is left alone.
async function fillWhen(dateLabel: string, timeLabel: string, date: string, time: string) {
  await setValue($(`input[aria-label="${dateLabel}"]`), date);
  if (time) await typeInto($(`input[aria-label="${timeLabel}"]`), time);
}

async function waitForTasksScreen() {
  await $(`${TITLE_XPATH} | ${NO_KEY_PROMPT}`).waitForDisplayed({ timeout: 10_000 });
}

When('I open Tasks', async () => {
  // From a module screen, go back to the main menu first.
  if (await $('button[aria-label="Back"]').isExisting()) await $('button[aria-label="Back"]').click();
  await $(MENU).waitForDisplayed({ timeout: 5_000 });
  await (await menuItem('Tasks')).click();
  await waitForTasksScreen();
});

When('I open Tasks again', async () => {
  await $('button[aria-label="Back"]').click();
  await $(MENU).waitForDisplayed({ timeout: 5_000 });
  await (await menuItem('Tasks')).click();
  await waitForTasksScreen();
});

Given('the Todoist key from .env.e2e is saved in Settings, API Keys', async () => {
  await (await menuItem('Settings')).click();
  await $('nav[aria-label="Sub-features"] button[aria-label="API Keys"]').click();
  await typeInto($('input[aria-label="Todoist API key"]'), process.env.TODOIST_API_KEY ?? '');
  await button('Save').click();
  await $('//p[.="Key saved"]').waitForDisplayed({ timeout: 5_000 });
});

Given(
  'the Todoist Inbox has the task {string} described {string} due {word} at {word}',
  async (title: string, description: string, date: string, time: string) => {
    await createInboxTask(title, description, date, time);
  },
);

When('I type {string} into the new task title', async (text: string) => {
  await typeInto($(TITLE), text);
});

When('I type {string} into the new task description', async (text: string) => {
  await typeInto($('input[aria-label="Description"]'), text);
});

When('I type {string} into the new task time', async (text: string) => {
  await typeInto($('input[aria-label="Time"]'), text);
});

When('I start editing the task {string}', async (title: string) => {
  await clickInRow(title, `Edit ${title}`);
});

// The field is one of the edit form's "title", "description" and "time".
When('I type {string} into the edit {word} field', async (text: string, field: string) => {
  await typeInto($(`input[aria-label="Edit ${field}"]`), text);
});

When('I rename the task {string} to {string}', async (title: string, newTitle: string) => {
  await clickInRow(title, `Edit ${title}`);
  await typeInto($('input[aria-label="Edit title"]'), newTitle);
  await button('Save').click();
});

When('I add the task {string}', async (title: string) => {
  await typeInto($(TITLE), title);
  await button('Add').click();
});

When(
  'I add the task {string} described {string} due {word} at {word}',
  async (title: string, description: string, date: string, time: string) => {
    await typeInto($(TITLE), title);
    await typeInto($('input[aria-label="Description"]'), description);
    await fillWhen('Date', 'Time', date, time);
    await button('Add').click();
  },
);

When('I click Add with the title empty', async () => {
  await $(TITLE).waitForDisplayed({ timeout: 5_000 });
  await button('Add').click();
});

When('I choose the date {word} in the new task form', async (date: string) => {
  await setValue($('input[aria-label="Date"]'), date);
});

When(
  'I edit the task {string} to {string} described {string} due {word} at {word}',
  async (title: string, newTitle: string, description: string, date: string, time: string) => {
    await clickInRow(title, `Edit ${title}`);
    await typeInto($('input[aria-label="Edit title"]'), newTitle);
    await typeInto($('input[aria-label="Edit description"]'), description);
    await fillWhen('Edit date', 'Edit time', date, time);
    await button('Save').click();
  },
);

When('I clear the date of the task {string}', async (title: string) => {
  await clickInRow(title, `Edit ${title}`);
  await clearDate($('input[aria-label="Edit date"]'));
  await button('Save').click();
});


When('I mark the task {string} done', async (title: string) => {
  await clickInRow(title, `Mark ${title} done`);
});

When('I delete the task {string} and confirm', async (title: string) => {
  await clickInRow(title, `Delete ${title}`);
  const dialog = $('[role="alertdialog"]');
  await dialog.waitForDisplayed({ timeout: 5_000 });
  await expect(dialog).toHaveText(expect.stringContaining(title));
  await dialog.$('button=Delete').click();
});

Then('Tasks asks for a key in Settings, API Keys', async () => {
  await expect($(NO_KEY_PROMPT)).toBeDisplayed();
  await expect($(TITLE)).not.toExist();
});

Then('Tasks shows the message {string}', async (message: string) => {
  const alert = $('[role="alert"]');
  await alert.waitForDisplayed({ timeout: 10_000 });
  await expect(alert).toHaveText(expect.stringContaining(message));
});

Then('the Tasks list shows {string}', async (title: string) => {
  await row(title).waitForDisplayed({ timeout: 10_000 });
});

Then(
  'the Tasks list shows {string} described {string} due {word} at {word}',
  async (title: string, description: string, date: string, time: string) => {
    const item = row(title);
    await item.waitForDisplayed({ timeout: 10_000 });
    const text = await item.getText();
    expect(text).toContain(description);
    expect(text).toContain(date);
    expect(text).toContain(time);
  },
);

Then('the Tasks list shows {string} with no date', async (title: string) => {
  const item = row(title);
  await item.waitForDisplayed({ timeout: 10_000 });
  await browser.waitUntil(async () => !/\d{4}-\d\d-\d\d/.test(await item.getText()), {
    timeout: 10_000,
    timeoutMsg: 'The task still shows a date',
  });
  expect(await item.getText()).not.toMatch(/\d\d:\d\d/);
});

Then('the Tasks list no longer shows {string}', async (title: string) => {
  await row(title).waitForExist({ reverse: true, timeout: 10_000 });
});

Then('the time field is disabled', async () => {
  await expect($('input[aria-label="Time"]')).toBeDisabled();
});

Then('the time field is enabled', async () => {
  await expect($('input[aria-label="Time"]')).toBeEnabled();
});

// Todoist answers at once, but a short poll tolerates the odd delay.
async function eventually<T>(read: () => Promise<T | undefined | false>, what: string): Promise<T> {
  let found: T | undefined | false;
  await browser.waitUntil(
    async () => {
      found = await read();
      return Boolean(found);
    },
    { timeout: 10_000, interval: 500, timeoutMsg: what },
  );
  return found as T;
}

Then('the Todoist Inbox has the task {string}', async (title: string) => {
  await eventually(() => findInboxTask(title), `Todoist has no Inbox task "${title}"`);
});

Then('Todoist shows {string} due {word} at {word}', async (title: string, date: string, time: string) => {
  const task = await eventually(() => findInboxTask(title), `Todoist has no Inbox task "${title}"`);
  expect(localDue(task.due)).toEqual({ date, time });
});

Then('Todoist shows {string} with no due date', async (title: string) => {
  const task = await eventually(() => findInboxTask(title), `Todoist has no Inbox task "${title}"`);
  expect(task.due).toBeNull();
});

Then('Todoist no longer lists {string} in the Inbox', async (title: string) => {
  await browser.waitUntil(async () => !(await inboxTasks()).some((t) => t.content === title), {
    timeout: 10_000,
    interval: 500,
    timeoutMsg: `Todoist still lists "${title}"`,
  });
});
