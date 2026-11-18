import { Given, Then, When } from '@wdio/cucumber-framework';
import { openScreen, openSettingsTab, setValue, typeInto } from './helpers';
import { createInboxTask, findInboxTask, inboxTasks, localDue, TEST_PREFIX } from './todoist';

const DIALOG = '[data-testid="add-task-dialog"]';
const NO_KEY_PROMPT = '//p[contains(., "Settings, API Keys")]';
const row = (title: string) => $(`//li[.//p[normalize-space(.)="${title}"]]`);
const button = (name: string) => $(`//button[normalize-space(.)="${name}"]`);
const dialog = () => $(DIALOG);
const dialogField = (label: string) => $(`${DIALOG} input[aria-label="${label}"]`);

async function openDialog() {
  await $('[data-testid="add-task"]').click();
  await dialog().waitForDisplayed({ timeout: 5_000 });
}

async function addFromDialog() {
  await dialog().$('button=Add').click();
}

// A due date worked out from the real day. Tokens keep the Todoist fixtures
// relative, because `today is` sets only the Rust clock.
export function dueDate(token: string): string {
  const offsets: Record<string, number> = { yesterday: -1, today: 0, tomorrow: 1 };
  const plus = /^plus(\d+)$/.exec(token);
  const days = offsets[token] ?? (plus ? Number(plus[1]) : null);
  if (days === null) return token;
  const now = new Date();
  const date = new Date(now.getFullYear(), now.getMonth(), now.getDate() + days);
  const two = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
}

const weekdayOf = (date: string) =>
  new Intl.DateTimeFormat('en-GB', { weekday: 'long', timeZone: 'UTC' }).format(new Date(`${date}T00:00:00Z`));

// The [test] titles the column holds, in the order they appear. The real Inbox
// holds other tasks, which no scenario asserts on.
async function columnTitles(name: string): Promise<string[]> {
  const titles = await browser.execute(
    (label) =>
      [...document.querySelectorAll(`section[aria-label="${label}"] li p.font-medium`)].map(
        (title) => title.textContent?.trim() ?? '',
      ),
    name,
  );
  return titles.filter((title) => title.startsWith(TEST_PREFIX));
}

// Clicks a button of a task's row. The list loads a moment after the screen
// opens, so this waits for the row first.
async function clickInRow(title: string, buttonLabel: string) {
  const item = row(title);
  await item.waitForDisplayed({ timeout:  20_000 });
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
  await $('//h1[.="Home"]').waitForDisplayed({ timeout: 10_000 });
}

When('I open Tasks', async () => {
  await openScreen('Tasks');
  await waitForTasksScreen();
});

When('I open Tasks again', async () => {
  await openScreen('Tasks');
  await waitForTasksScreen();
});

Given('the Todoist key from .env.e2e is saved in Settings, API Keys', async () => {
  await openSettingsTab('unique');
  await $('//h3[.="Todoist API key"]').waitForDisplayed({ timeout: 5_000 });
  await typeInto($('input[aria-label="Todoist API key"]'), process.env.TODOIST_API_KEY ?? '');
  await button('Save').click();
  await $('//p[.="Key saved"]').waitForDisplayed({ timeout: 5_000 });
});

Given(
  'the Todoist Inbox has the task {string} described {string} due {word} at {word}',
  async (title: string, description: string, date: string, time: string) => {
    await createInboxTask(title, description, dueDate(date), time);
  },
);

Given('the Todoist Inbox has the task {string} described {string} with no due date', async (title: string, description: string) => {
  await createInboxTask(title, description, null);
});

When('I open the add-task dialog', async () => {
  await openDialog();
});

When('I type {string} into the dialog title', async (text: string) => {
  await typeInto(dialogField('Title'), text);
});

When('I type {string} into the dialog description', async (text: string) => {
  await typeInto(dialogField('Description'), text);
});

When('I type {string} into the dialog time', async (text: string) => {
  await typeInto(dialogField('Time'), text);
});

// Leaving the field is what turns typed text into HH:MM.
When('I leave the dialog time field', async () => {
  await browser.execute(() => (document.activeElement as HTMLElement | null)?.blur());
});

When('I choose the date {word} in the dialog', async (date: string) => {
  await setValue(dialogField('Date'), date);
});

When('I click Add in the dialog with the title empty', async () => {
  await addFromDialog();
});

When('I click Add in the dialog', async () => {
  await addFromDialog();
});

When('I press Escape in the dialog', async () => {
  await browser.keys('Escape');
});

When('I click {string} in the dialog', async (name: string) => {
  await dialog().$(`button=${name}`).click();
});

When('I click Undo', async () => {
  await button('Undo').click();
});

// Picking an hour closes the wheels, so the minutes take a second opening. The
// wheels sit in a popover portalled to the page, outside the dialog element.
When('I pick hour {word} and minute {word} from the time wheels', async (hour: string, minute: string) => {
  await dialog().$('button[aria-label="Pick time"]').click();
  const hours = $('[aria-label="Hours"]');
  await hours.waitForDisplayed({ timeout: 5_000 });
  await hours.$(`button=${hour}`).click();
  await dialog().$('button[aria-label="Pick time"]').click();
  const minutes = $('[aria-label="Minutes"]');
  await minutes.waitForDisplayed({ timeout: 5_000 });
  await minutes.$(`button=${minute}`).click();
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
  await openDialog();
  await typeInto(dialogField('Title'), title);
  const add = dialog().$('button=Add');
  await browser.waitUntil(async () => await add.isEnabled(), { timeout: 10_000, timeoutMsg: 'Add stayed disabled' });
  await add.click();
  try {
    await row(title).waitForDisplayed({ timeout: 22_000 });
    await dialog().waitForExist({ reverse: true, timeout: 5_000 });
  } catch {
    const alert = $('[role="alert"]');
    const message = (await alert.isExisting()) ? await alert.getText() : 'no alert';
    const fields = await browser.execute(() =>
      [...document.querySelectorAll('input')].map((input) => ({
        label: input.getAttribute('aria-label'),
        value: input.value,
        disabled: input.disabled,
        valid: input.checkValidity(),
      })),
    );
    throw new Error(`Adding "${title}" showed ${message}. Fields: ${JSON.stringify(fields)}`);
  }
});

When(
  'I add the task {string} described {string} due {word} at {word}',
  async (title: string, description: string, date: string, time: string) => {
    await openDialog();
    await typeInto(dialogField('Title'), title);
    await typeInto(dialogField('Description'), description);
    await setValue(dialogField('Date'), dueDate(date));
    await typeInto(dialogField('Time'), time);
    const add = dialog().$('button=Add');
    await browser.waitUntil(async () => await add.isEnabled(), { timeout: 10_000, timeoutMsg: 'Add stayed disabled' });
    await add.click();
    try {
      await row(title).waitForDisplayed({ timeout: 22_000 });
      await dialog().waitForExist({ reverse: true, timeout: 5_000 });
    } catch {
      const alert = $('[role="alert"]');
      const message = (await alert.isExisting()) ? await alert.getText() : 'no alert';
      const fields = await browser.execute(() =>
        [...document.querySelectorAll('input')].map((input) => ({
          label: input.getAttribute('aria-label'),
          value: input.value,
          disabled: input.disabled,
          valid: input.checkValidity(),
        })),
      );
      const addState = await browser.execute(() => {
        const target = [...document.querySelectorAll('button')].find((one) => one.textContent?.trim() === 'Add');
        return { disabled: (target as HTMLButtonElement | undefined)?.disabled, type: target?.getAttribute('type') };
      });
      throw new Error(`Adding "${title}" showed ${message}. Fields: ${JSON.stringify(fields)}. Add: ${JSON.stringify(addState)}`);
    }
  },
);

When(
  'I edit the task {string} to {string} described {string} due {word} at {word}',
  async (title: string, newTitle: string, description: string, date: string, time: string) => {
    await clickInRow(title, `Edit ${title}`);
    await typeInto($('input[aria-label="Edit title"]'), newTitle);
    await typeInto($('input[aria-label="Edit description"]'), description);
    await fillWhen('Edit date', 'Edit time', dueDate(date), time);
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
  await expect(dialogField('Title')).not.toExist();
});

Then('the add-task dialog is open', async () => {
  await dialog().waitForDisplayed({ timeout: 5_000 });
});

Then('the add-task dialog is closed', async () => {
  await dialog().waitForExist({ reverse: true, timeout: 5_000 });
});

Then('the add-task dialog shows {string}', async (text: string) => {
  await expect(dialog()).toHaveText(expect.stringContaining(text));
});

Then('the dialog title field holds {string}', async (text: string) => {
  await expect(dialogField('Title')).toHaveValue(text);
});

Then('the dialog time field holds {string}', async (text: string) => {
  const field = dialogField('Time');
  await browser.waitUntil(async () => (await field.getValue()) === text, {
    timeout: 5_000,
    timeoutMsg: `The time field did not hold ${text}`,
  });
});

Then('a toast says {string}', async (text: string) => {
  const toast = $('[data-sonner-toast]');
  await toast.waitForDisplayed({ timeout: 5_000 });
  await expect(toast).toHaveText(expect.stringContaining(text));
});

Then('there is no toast', async () => {
  await expect($('[data-sonner-toast]')).not.toExist();
});

Then('Settings opens on the API key tab', async () => {
  await expect($('[data-testid="settings-tab-unique"]')).toHaveAttribute('aria-current', 'page');
  await expect($('[data-testid="settings-section"][data-section="unique"]')).toBeDisplayed();
});

Then('Backspace in the dialog field keeps the dialog open', async () => {
  await browser.keys('Backspace');
  await expect(dialog()).toBeDisplayed();
  await expect($('[data-testid="sub-feature"]')).toHaveAttribute('data-sub-feature', 'tasks');
});

Then('Tasks shows the message {string}', async (message: string) => {
  const alert = $('[role="alert"]');
  await alert.waitForDisplayed({ timeout: 10_000 });
  await expect(alert).toHaveText(expect.stringContaining(message));
});

Then('the Tasks list shows {string}', async (title: string) => {
  await row(title).waitForDisplayed({ timeout: 22_000 });
});

Then(
  'the Tasks list shows {string} described {string} due {word} at {word}',
  async (title: string, description: string, date: string, time: string) => {
    const item = row(title);
    await item.waitForDisplayed({ timeout:  20_000 });
    const text = await item.getText();
    expect(text).toContain(description);
    expect(text).toContain(date);
    expect(text).toContain(time);
  },
);

Then('the Tasks list shows {string} with no date', async (title: string) => {
  const item = row(title);
  try {
    await item.waitForDisplayed({ timeout:  20_000 });
  } catch {
    const page = await browser.execute(() => document.body.innerText);
    throw new Error(`The task "${title}" was not on screen. The page held:\n${page}`);
  }
  await browser.waitUntil(async () => !/\d{4}-\d\d-\d\d/.test(await item.getText()), {
    timeout: 10_000,
    timeoutMsg: 'The task still shows a date',
  });
  expect(await item.getText()).not.toMatch(/\d\d:\d\d/);
});

Then('the Tasks list no longer shows {string}', async (title: string) => {
  await row(title).waitForExist({ reverse: true, timeout: 20_000 });
});

Then('the Tasks column {string} holds {string}', async (column: string, list: string) => {
  const expected = list.split(', ');
  try {
    await browser.waitUntil(async () => JSON.stringify(await columnTitles(column)) === JSON.stringify(expected), {
      timeout: 20_000,
    });
  } catch {
    const actual = await columnTitles(column);
    throw new Error(`The ${column} column held ${JSON.stringify(actual)}, not ${JSON.stringify(expected)}`);
  }
  expect(await columnTitles(column)).toEqual(expected);
});

Then('the Tasks column {string} does not hold {string}', async (column: string, title: string) => {
  await browser.waitUntil(async () => !(await columnTitles(column)).includes(title), {
    timeout: 20_000,
    timeoutMsg: `The ${column} column still held ${title}`,
  });
});

Then('the task {string} shows the {string} pill', async (title: string, label: string) => {
  const item = row(title);
  await item.waitForDisplayed({ timeout:  20_000 });
  const badge = item.$('[data-slot="badge"]');
  await badge.waitForDisplayed({ timeout: 5_000 });
  expect((await badge.getText()).trim()).toBe(label);
});

Then('the task {string} due {word} shows its weekday pill', async (title: string, token: string) => {
  const item = row(title);
  await item.waitForDisplayed({ timeout:  20_000 });
  const badge = item.$('[data-slot="badge"]');
  await badge.waitForDisplayed({ timeout: 5_000 });
  expect((await badge.getText()).trim()).toBe(weekdayOf(dueDate(token)));
});

Then('the task {string} due {word} shows its date and no pill', async (title: string, token: string) => {
  const item = row(title);
  await item.waitForDisplayed({ timeout:  20_000 });
  expect(await item.getText()).toContain(dueDate(token));
  expect(await item.$('[data-slot="badge"]').isExisting()).toBe(false);
});

Then('the time field is disabled', async () => {
  await expect(dialogField('Time')).toBeDisabled();
});

Then('the time field is enabled', async () => {
  await expect(dialogField('Time')).toBeEnabled();
});

// Todoist answers at once, but a short poll tolerates the odd delay.
async function eventually<T>(read: () => Promise<T | undefined | false>, what: string): Promise<T> {
  let found: T | undefined | false;
  await browser.waitUntil(
    async () => {
      found = await read();
      return Boolean(found);
    },
    { timeout:  20_000, interval: 500, timeoutMsg: what },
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
    timeout: 20_000,
    interval: 500,
    timeoutMsg: `Todoist still lists "${title}"`,
  });
});
