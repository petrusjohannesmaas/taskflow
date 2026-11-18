import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/svelte';
import { mockIPC } from '@tauri-apps/api/mocks';
import { toast } from 'svelte-sonner';
import Tasks from './Tasks.svelte';
import TasksWithToaster from '../../test/TasksWithToaster.svelte';
import { taskDialog } from './taskDialog.svelte';
import { navigation } from '../../lib/navigation.svelte';
import { time } from './index';

const subFeature = time.subFeatures[0];

type Task = { id: string; title: string; description: string; date: string | null; time: string | null };
type Call = { cmd: string; args: Record<string, unknown> };
type Failure = { kind: string; message: string };

// A fake backend holding an Inbox. `failing` names commands that reject.
function backend(options: { keySaved?: boolean; tasks?: Task[]; failing?: Record<string, Failure> } = {}) {
  const calls: Call[] = [];
  const state = { tasks: options.tasks ?? [], failing: options.failing ?? {}, keySaved: options.keySaved ?? true };
  mockIPC((cmd, args) => {
    const a = (args ?? {}) as Record<string, unknown>;
    calls.push({ cmd, args: a });
    if (state.failing[cmd]) throw state.failing[cmd];
    if (!state.keySaved) throw { kind: 'no_key', message: 'No Todoist API key is saved.' };
    if (cmd === 'list_tasks') return state.tasks;
    if (cmd === 'add_task') {
      const input = a.input as { title: string; description?: string; date?: string; time?: string };
      const task = {
        id: `new${state.tasks.length + 1}`,
        title: input.title,
        description: input.description ?? '',
        date: input.date ?? null,
        time: input.time ?? null,
      };
      state.tasks = [...state.tasks, task];
      return task;
    }
    if (cmd === 'update_task') {
      const input = a.input as { title: string; description?: string; date?: string; time?: string };
      state.tasks = state.tasks.map((t) =>
        t.id === a.id
          ? { ...t, title: input.title, description: input.description ?? '', date: input.date ?? null, time: input.time ?? null }
          : t,
      );
      return state.tasks.find((t) => t.id === a.id);
    }
    if (cmd === 'complete_task' || cmd === 'delete_task') state.tasks = state.tasks.filter((t) => t.id !== a.id);
    return undefined;
  });
  return { calls, state };
}

const milk: Task = { id: 't1', title: 'Buy milk', description: 'Two litres', date: '2026-10-20', time: '09:30' };
const post: Task = { id: 't2', title: 'Post the parcel', description: '', date: null, time: null };

beforeEach(() => {
  // Only the date is frozen, so the timers the testing library uses still run.
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 9, 14, 12, 0));
  // The dialog's state outlives each render, so every test starts closed.
  taskDialog.close();
});

afterEach(async () => {
  vi.useRealTimers();
  // A toast is shared state too. Dismissing flags it, and the mounted Toaster removes it
  // a moment later, so wait for that before the next test mounts a new Toaster.
  toast.dismiss();
  await waitFor(() => expect(document.querySelector('[data-sonner-toast]')).toBeNull());
});

const titleField = () => screen.getByLabelText('Title') as HTMLInputElement;
const timeField = () => screen.getByLabelText('Time') as HTMLInputElement;
const dateField = () => screen.getByLabelText('Date') as HTMLInputElement;
const add = () => screen.getByRole('button', { name: 'Add' });
const row = (title: string) => screen.getByText(title).closest('li') as HTMLElement;
const waitUntilGone = (text: string) => waitFor(() => expect(screen.queryByText(text)).toBeNull());

async function ready() {
  render(Tasks, { subFeature });
  await screen.findByText('Upcoming');
}

// The add form lives in the dialog now, so a test that adds opens it first.
async function openAdd() {
  await ready();
  taskDialog.open();
  await screen.findByLabelText('Title');
}

describe('Tasks', () => {
  it('tells the user to add a key in Settings, API Keys when none is saved', async () => {
    backend({ keySaved: false });
    render(Tasks, { subFeature });

    expect(await screen.findByText(/Settings, API Keys/)).toBeTruthy();
    expect(screen.queryByLabelText('Title')).toBeNull();
  });

  it('lists every task with its title, description, date and time', async () => {
    backend({ tasks: [milk, post] });
    await ready();

    const first = within(await screen.findByText('Buy milk').then((e) => e.closest('li') as HTMLElement));
    expect(first.getByText('Two litres')).toBeTruthy();
    expect(first.getByText('Tuesday')).toBeTruthy();
    expect(first.getByText('09:30')).toBeTruthy();
    expect(screen.getByText('Post the parcel')).toBeTruthy();
  });

  it('says so when the Inbox is empty', async () => {
    backend({ tasks: [] });
    await ready();

    expect(await screen.findByText('Your Inbox is empty.')).toBeTruthy();
    expect(screen.queryByText('Nothing upcoming.')).toBeNull();
    expect(screen.queryByText('Nothing overdue.')).toBeNull();
    expect(screen.queryByText('No unplanned tasks.')).toBeNull();
  });

  it('puts each task in the column its due date gives it', async () => {
    backend({
      tasks: [
        { id: 'o', title: 'Old thing', description: '', date: '2026-10-10', time: null },
        { id: 'u', title: 'Today thing', description: '', date: '2026-10-14', time: null },
        { id: 'n', title: 'Someday thing', description: '', date: null, time: null },
      ],
    });
    await ready();
    await screen.findByText('Old thing');

    const column = (name: string) => document.querySelector(`section[aria-label="${name}"]`) as HTMLElement;
    expect(within(column('Upcoming')).getByText('Today thing')).toBeTruthy();
    expect(within(column('Overdue')).getByText('Old thing')).toBeTruthy();
    expect(within(column('Unplanned')).getByText('Someday thing')).toBeTruthy();
    expect(within(column('Upcoming')).queryByText('Old thing')).toBeNull();
  });

  it('shows a short line for a column or block with nothing in it', async () => {
    backend({ tasks: [milk, post] });
    await ready();
    await screen.findByText('Buy milk');

    expect(screen.getByText('Nothing overdue.')).toBeTruthy();
    expect(screen.queryByText('Nothing upcoming.')).toBeNull();
    expect(screen.queryByText('No unplanned tasks.')).toBeNull();
  });

  it('says Unplanned is empty when every task has a date', async () => {
    backend({ tasks: [milk] });
    await ready();
    await screen.findByText('Buy milk');

    expect(screen.getByText('No unplanned tasks.')).toBeTruthy();
  });

  it('says Upcoming and Overdue are empty when no task has a date', async () => {
    backend({ tasks: [post] });
    await ready();
    await screen.findByText('Post the parcel');

    expect(screen.getByText('Nothing upcoming.')).toBeTruthy();
    expect(screen.getByText('Nothing overdue.')).toBeTruthy();
    expect(screen.queryByText('No unplanned tasks.')).toBeNull();
  });

  it('shows an Overdue, Today, Tomorrow or weekday pill, and a plain date further ahead', async () => {
    backend({
      tasks: [
        { id: 'o', title: 'Old thing', description: '', date: '2026-10-13', time: null },
        { id: 't', title: 'Today thing', description: '', date: '2026-10-14', time: null },
        { id: 'm', title: 'Tomorrow thing', description: '', date: '2026-10-15', time: null },
        { id: 'w', title: 'Friday thing', description: '', date: '2026-10-16', time: null },
        { id: 'f', title: 'Far thing', description: '', date: '2026-10-25', time: null },
      ],
    });
    await ready();
    await screen.findByText('Old thing');

    expect(within(row('Old thing')).getByText('Overdue')).toBeTruthy();
    expect(within(row('Today thing')).getByText('Today')).toBeTruthy();
    expect(within(row('Tomorrow thing')).getByText('Tomorrow')).toBeTruthy();
    expect(within(row('Friday thing')).getByText('Friday')).toBeTruthy();
    expect(within(row('Far thing')).getByText('2026-10-25')).toBeTruthy();
    expect(within(row('Far thing')).queryByText(/Overdue|Today|Tomorrow|Friday/)).toBeNull();
  });

  it('asks for the tasks when it opens', async () => {
    const { calls } = backend({ tasks: [milk] });
    await ready();

    await screen.findByText('Buy milk');
    expect(calls.map((c) => c.cmd)).toEqual(['list_tasks']);
  });

  it('keeps the time field disabled until a date is chosen', async () => {
    backend();
    await openAdd();

    expect(timeField().disabled).toBe(true);
    await fireEvent.input(dateField(), { target: { value: '2026-10-20' } });
    expect(timeField().disabled).toBe(false);
  });

  it('clears and disables the time again when the date is cleared', async () => {
    backend();
    await openAdd();
    await fireEvent.input(dateField(), { target: { value: '2026-10-20' } });
    await fireEvent.input(timeField(), { target: { value: '09:30' } });

    await fireEvent.input(dateField(), { target: { value: '' } });

    expect(timeField().disabled).toBe(true);
    expect(timeField().value).toBe('');
  });

  it('adds a task with a title, description, date and time, then shows the reloaded list', async () => {
    const { calls } = backend();
    await openAdd();

    await fireEvent.input(titleField(), { target: { value: '  Call the bank ' } });
    await fireEvent.input(screen.getByLabelText('Description'), { target: { value: 'About the card' } });
    await fireEvent.input(dateField(), { target: { value: '2026-10-14' } });
    await fireEvent.input(timeField(), { target: { value: '14:15' } });
    await fireEvent.click(add());

    expect(await screen.findByText('Call the bank')).toBeTruthy();
    expect(calls.find((c) => c.cmd === 'add_task')?.args).toEqual({
      input: { title: 'Call the bank', description: 'About the card', date: '2026-10-14', time: '14:15' },
    });
    expect(calls.map((c) => c.cmd)).toEqual(['list_tasks', 'add_task', 'list_tasks']);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.queryByText('Your Inbox is empty.')).toBeNull();
  });

  it('sends null for a description, date and time left empty', async () => {
    const { calls } = backend();
    await openAdd();

    await fireEvent.input(titleField(), { target: { value: 'Just a title' } });
    await fireEvent.click(add());

    await screen.findByText('Just a title');
    expect(calls.find((c) => c.cmd === 'add_task')?.args).toEqual({
      input: { title: 'Just a title', description: null, date: null, time: null },
    });
  });

  it('edits a task and shows the change from the reloaded list', async () => {
    const { calls } = backend({ tasks: [milk] });
    await ready();
    await screen.findByText('Buy milk');

    const item = row('Buy milk');
    await fireEvent.click(within(item).getByRole('button', { name: 'Edit Buy milk' }));
    const edit = within(item);
    await fireEvent.input(edit.getByLabelText('Edit title'), { target: { value: 'Buy oat milk' } });
    await fireEvent.input(edit.getByLabelText('Edit description'), { target: { value: 'One litre' } });
    await fireEvent.input(edit.getByLabelText('Edit date'), { target: { value: '2026-10-13' } });
    await fireEvent.input(edit.getByLabelText('Edit time'), { target: { value: '10:00' } });
    await fireEvent.click(edit.getByRole('button', { name: 'Save' }));

    expect(await screen.findByText('Buy oat milk')).toBeTruthy();
    expect(calls.find((c) => c.cmd === 'update_task')?.args).toEqual({
      id: 't1',
      input: { title: 'Buy oat milk', description: 'One litre', date: '2026-10-13', time: '10:00' },
    });
    expect(screen.getByText('One litre')).toBeTruthy();
    expect(within(row('Buy oat milk')).getByText('Overdue')).toBeTruthy();
    expect(screen.getByText('10:00')).toBeTruthy();
    expect(calls.at(-1)?.cmd).toBe('list_tasks');
  });

  it('starts an edit from the task as it is', async () => {
    backend({ tasks: [milk] });
    await ready();
    await screen.findByText('Buy milk');

    await fireEvent.click(screen.getByRole('button', { name: 'Edit Buy milk' }));

    expect((screen.getByLabelText('Edit title') as HTMLInputElement).value).toBe('Buy milk');
    expect((screen.getByLabelText('Edit description') as HTMLInputElement).value).toBe('Two litres');
    expect((screen.getByLabelText('Edit date') as HTMLInputElement).value).toBe('2026-10-20');
    expect((screen.getByLabelText('Edit time') as HTMLInputElement).value).toBe('09:30');
  });

  it('clearing the date in an edit also clears the time', async () => {
    const { calls } = backend({ tasks: [milk] });
    await ready();
    await screen.findByText('Buy milk');
    await fireEvent.click(screen.getByRole('button', { name: 'Edit Buy milk' }));

    await fireEvent.input(screen.getByLabelText('Edit date'), { target: { value: '' } });

    expect((screen.getByLabelText('Edit time') as HTMLInputElement).disabled).toBe(true);
    expect((screen.getByLabelText('Edit time') as HTMLInputElement).value).toBe('');
    await fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(screen.queryByLabelText('Edit title')).toBeNull());
    expect(calls.find((c) => c.cmd === 'update_task')?.args).toEqual({
      id: 't1',
      input: { title: 'Buy milk', description: 'Two litres', date: null, time: null },
    });
  });

  it('asks to keep the due value when only the title or description is edited', async () => {
    const { calls } = backend({ tasks: [milk] });
    await ready();
    await screen.findByText('Buy milk');
    await fireEvent.click(screen.getByRole('button', { name: 'Edit Buy milk' }));

    await fireEvent.input(screen.getByLabelText('Edit title'), { target: { value: 'Buy oat milk' } });
    await fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(screen.queryByLabelText('Edit title')).toBeNull());
    expect(calls.find((c) => c.cmd === 'update_task')?.args).toEqual({
      id: 't1',
      input: { title: 'Buy oat milk', description: 'Two litres', date: '2026-10-20', time: '09:30', keep_due: true },
    });
  });

  it('does not keep the due value when only the time is edited', async () => {
    const { calls } = backend({ tasks: [milk] });
    await ready();
    await screen.findByText('Buy milk');
    await fireEvent.click(screen.getByRole('button', { name: 'Edit Buy milk' }));

    await fireEvent.input(screen.getByLabelText('Edit time'), { target: { value: '10:15' } });
    await fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(screen.queryByLabelText('Edit title')).toBeNull());
    expect(calls.find((c) => c.cmd === 'update_task')?.args).toEqual({
      id: 't1',
      input: { title: 'Buy milk', description: 'Two litres', date: '2026-10-20', time: '10:15' },
    });
  });

  it('editing the time to 930 saves 09:30', async () => {
    const { calls } = backend({ tasks: [{ id: 't1', title: 'Buy milk', description: '', date: '2026-10-15', time: '08:00' }] });
    await ready();
    await screen.findByText('Buy milk');
    await fireEvent.click(screen.getByRole('button', { name: 'Edit Buy milk' }));

    await fireEvent.input(screen.getByLabelText('Edit time'), { target: { value: '930' } });
    await fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(screen.queryByLabelText('Edit title')).toBeNull());
    expect(calls.find((c) => c.cmd === 'update_task')?.args).toEqual({
      id: 't1',
      input: { title: 'Buy milk', description: null, date: '2026-10-15', time: '09:30' },
    });
  });

  it('an impossible edited time blocks the save', async () => {
    const { calls } = backend({ tasks: [{ id: 't1', title: 'Buy milk', description: '', date: '2026-10-15', time: '08:00' }] });
    await ready();
    await screen.findByText('Buy milk');
    await fireEvent.click(screen.getByRole('button', { name: 'Edit Buy milk' }));

    await fireEvent.input(screen.getByLabelText('Edit time'), { target: { value: '21.5' } });
    await fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    expect(await screen.findByText('Enter a time such as 09:30.')).toBeTruthy();
    expect(calls.map((c) => c.cmd)).toEqual(['list_tasks']);
    expect(screen.getByLabelText('Edit title')).toBeTruthy();
  });

  it('cancels an edit without calling the backend', async () => {
    const { calls } = backend({ tasks: [milk] });
    await ready();
    await screen.findByText('Buy milk');
    await fireEvent.click(screen.getByRole('button', { name: 'Edit Buy milk' }));

    await fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));

    expect(screen.queryByLabelText('Edit title')).toBeNull();
    expect(calls.map((c) => c.cmd)).toEqual(['list_tasks']);
  });

  it('marks a task done, and the reloaded list no longer has it', async () => {
    const { calls } = backend({ tasks: [milk, post] });
    await ready();
    await screen.findByText('Buy milk');

    await fireEvent.click(screen.getByRole('button', { name: 'Mark Buy milk done' }));

    await waitUntilGone('Buy milk');
    expect(calls.find((c) => c.cmd === 'complete_task')?.args).toEqual({ id: 't1' });
    expect(screen.getByText('Post the parcel')).toBeTruthy();
  });

  it('asks once before deleting, naming the task, and deletes after confirming', async () => {
    const { calls } = backend({ tasks: [milk, post] });
    await ready();
    await screen.findByText('Buy milk');

    await fireEvent.click(screen.getByRole('button', { name: 'Delete Buy milk' }));
    const dialog = screen.getByRole('alertdialog');
    expect(dialog.textContent).toContain('Buy milk');
    expect(calls.map((c) => c.cmd)).toEqual(['list_tasks']);
    await fireEvent.click(within(dialog).getByRole('button', { name: 'Delete' }));

    await waitUntilGone('Buy milk');
    expect(calls.find((c) => c.cmd === 'delete_task')?.args).toEqual({ id: 't1' });
    expect(screen.queryByRole('alertdialog')).toBeNull();
  });

  it('keeps the task when the delete is cancelled', async () => {
    const { calls } = backend({ tasks: [milk] });
    await ready();
    await screen.findByText('Buy milk');

    await fireEvent.click(screen.getByRole('button', { name: 'Delete Buy milk' }));
    await fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Cancel' }));

    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(screen.getByText('Buy milk')).toBeTruthy();
    expect(calls.map((c) => c.cmd)).toEqual(['list_tasks']);
  });

  it('shows the message and leaves the list as it was when an add is rejected', async () => {
    const { state } = backend({ tasks: [milk] });
    await openAdd();
    state.failing = { add_task: { kind: 'network', message: 'Todoist answered with an error (HTTP 400).' } };

    await fireEvent.input(titleField(), { target: { value: 'New thing' } });
    await fireEvent.click(add());

    const dialog = screen.getByRole('dialog');
    expect((await within(dialog).findByRole('alert')).textContent).toContain('HTTP 400');
    expect(screen.getByText('Buy milk')).toBeTruthy();
    expect(screen.queryByText('New thing')).toBeNull();
    expect(titleField().value).toBe('New thing');
  });

  it('shows the message and keeps the task when a delete fails', async () => {
    const { state } = backend({ tasks: [milk] });
    await ready();
    await screen.findByText('Buy milk');
    state.failing = { delete_task: { kind: 'network', message: 'Could not reach Todoist. Check the internet connection.' } };

    await fireEvent.click(screen.getByRole('button', { name: 'Delete Buy milk' }));
    await fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Delete' }));

    expect((await screen.findByRole('alert')).textContent).toContain('Could not reach Todoist');
    expect(screen.getByText('Buy milk')).toBeTruthy();
  });

  it('points to Settings, API Keys when Todoist rejects the key', async () => {
    backend({ failing: { list_tasks: { kind: 'rejected_key', message: 'Todoist rejected the API key.' } } });
    render(Tasks, { subFeature });

    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toBe('Todoist rejected the API key. Check the key in Settings, API Keys.');
  });

  it('shows the message when Todoist cannot be reached on opening, without claiming the Inbox is empty', async () => {
    backend({ failing: { list_tasks: { kind: 'network', message: 'Could not reach Todoist. Check the internet connection.' } } });
    render(Tasks, { subFeature });

    expect((await screen.findByRole('alert')).textContent).toContain('Could not reach Todoist');
    expect(screen.queryByText('Your Inbox is empty.')).toBeNull();
  });

  it('keeps the list when a reload after a change fails', async () => {
    const { state } = backend({ tasks: [milk, post] });
    await ready();
    await screen.findByText('Buy milk');
    state.failing = { list_tasks: { kind: 'network', message: 'Could not reach Todoist. Check the internet connection.' } };

    await fireEvent.click(screen.getByRole('button', { name: 'Mark Post the parcel done' }));

    expect((await screen.findByRole('alert')).textContent).toContain('Could not reach Todoist');
    expect(screen.getByText('Buy milk')).toBeTruthy();
    expect(screen.getByText('Post the parcel')).toBeTruthy();
  });
});

describe('the add-task dialog', () => {
  it('the dialog adds a task with every field', async () => {
    const { calls } = backend();
    render(TasksWithToaster, { subFeature });
    await screen.findByText('Your Inbox is empty.');
    expect(screen.queryByLabelText('Title')).toBeNull();

    taskDialog.open();
    await fireEvent.input(await screen.findByLabelText('Title'), { target: { value: 'Buy milk' } });
    await fireEvent.input(screen.getByLabelText('Description'), { target: { value: 'Two litres' } });
    await fireEvent.input(dateField(), { target: { value: '2026-10-15' } });
    await fireEvent.input(timeField(), { target: { value: '930' } });
    await fireEvent.click(add());

    expect(await screen.findByText('Buy milk')).toBeTruthy();
    expect(calls.find((c) => c.cmd === 'add_task')?.args).toEqual({
      input: { title: 'Buy milk', description: 'Two litres', date: '2026-10-15', time: '09:30' },
    });
    expect(calls.map((c) => c.cmd)).toEqual(['list_tasks', 'add_task', 'list_tasks']);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('an empty title adds nothing and keeps the dialog open', async () => {
    const { calls } = backend();
    render(TasksWithToaster, { subFeature });
    await screen.findByText('Your Inbox is empty.');

    taskDialog.open();
    await screen.findByLabelText('Title');
    await fireEvent.click(add());

    const dialog = screen.getByRole('dialog');
    expect((await within(dialog).findByRole('alert')).textContent).toContain('Enter a title for the task.');
    expect(screen.getByRole('dialog')).toBeTruthy();
    expect(calls.map((c) => c.cmd)).toEqual(['list_tasks']);
  });

  it('clearing the date in the dialog clears and disables the time', async () => {
    backend();
    render(TasksWithToaster, { subFeature });
    await screen.findByText('Your Inbox is empty.');

    taskDialog.open();
    await screen.findByLabelText('Title');
    await fireEvent.input(dateField(), { target: { value: '2026-10-20' } });
    await fireEvent.input(timeField(), { target: { value: '09:30' } });
    expect(timeField().disabled).toBe(false);

    await fireEvent.input(dateField(), { target: { value: '' } });

    expect(timeField().disabled).toBe(true);
    expect(timeField().value).toBe('');
  });

  it('a refused add keeps the draft and shows the error', async () => {
    const { state } = backend({ tasks: [milk] });
    render(TasksWithToaster, { subFeature });
    await screen.findByText('Buy milk');
    state.failing = { add_task: { kind: 'network', message: 'Todoist answered with an error (HTTP 400).' } };

    taskDialog.open();
    await screen.findByLabelText('Title');
    await fireEvent.input(titleField(), { target: { value: 'New thing' } });
    await fireEvent.input(screen.getByLabelText('Description'), { target: { value: 'Notes' } });
    await fireEvent.input(dateField(), { target: { value: '2026-10-20' } });
    await fireEvent.input(timeField(), { target: { value: '10:15' } });
    await fireEvent.click(add());

    const dialog = screen.getByRole('dialog');
    expect((await within(dialog).findByRole('alert')).textContent).toContain('HTTP 400');
    expect(titleField().value).toBe('New thing');
    expect((screen.getByLabelText('Description') as HTMLInputElement).value).toBe('Notes');
    expect(dateField().value).toBe('2026-10-20');
    expect(timeField().value).toBe('10:15');
  });

  it('without a key the dialog points to Settings', async () => {
    backend({ keySaved: false });
    render(TasksWithToaster, { subFeature });
    await screen.findByText(/Settings, API Keys/);

    taskDialog.open();
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Add your Todoist API key in Settings to add tasks.')).toBeTruthy();
    await fireEvent.click(within(dialog).getByRole('button', { name: 'Open Settings' }));

    expect(navigation.area).toBe('settings');
    expect(navigation.settingsSection).toBe('unique');
  });

  it('closing a draft offers Undo for 5 seconds', async () => {
    backend();
    render(TasksWithToaster, { subFeature });
    await screen.findByText('Your Inbox is empty.');
    // The toast timing needs a fake clock, but waiting for it still has to
    // move, so the clock follows real time until the test advances it.
    vi.useFakeTimers({ shouldAdvanceTime: true });

    taskDialog.open();
    await fireEvent.input(await screen.findByLabelText('Title'), { target: { value: 'Buy milk' } });
    await fireEvent.keyDown(titleField(), { key: 'Escape' });

    expect(await screen.findByText('Task discarded')).toBeTruthy();
    expect(screen.queryByRole('dialog')).toBeNull();

    await fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    expect((await screen.findByLabelText('Title') as HTMLInputElement).value).toBe('Buy milk');

    await fireEvent.keyDown(titleField(), { key: 'Escape' });
    expect(await screen.findByText('Task discarded')).toBeTruthy();

    await vi.advanceTimersByTimeAsync(5000);
    await waitFor(() => expect(screen.queryByText('Task discarded')).toBeNull());
  }, 20_000);

  it("an invalid time holds the dialog's save and says why", async () => {
    const { calls } = backend();
    render(TasksWithToaster, { subFeature });
    await screen.findByText('Your Inbox is empty.');

    taskDialog.open();
    await screen.findByLabelText('Title');
    await fireEvent.input(titleField(), { target: { value: 'Buy milk' } });
    await fireEvent.input(dateField(), { target: { value: '2026-10-15' } });
    await fireEvent.input(timeField(), { target: { value: '21.5' } });
    await fireEvent.click(add());

    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByText('Enter a time such as 09:30.')).toBeTruthy();
    expect(calls.map((c) => c.cmd)).toEqual(['list_tasks']);
  });

  it('the dialog opens without the screen\'s error', async () => {
    backend({ failing: { list_tasks: { kind: 'rejected_key', message: 'Todoist rejected the API key.' } } });
    render(TasksWithToaster, { subFeature });
    await screen.findByText(/Todoist rejected the API key/);

    taskDialog.open();
    const dialog = await screen.findByRole('dialog');

    expect(within(dialog).queryByRole('alert')).toBeNull();
  });

  it('a dialog message leaves with the dialog', async () => {
    backend();
    render(TasksWithToaster, { subFeature });
    await screen.findByText('Your Inbox is empty.');

    taskDialog.open();
    await screen.findByLabelText('Title');
    await fireEvent.click(add());
    await within(screen.getByRole('dialog')).findByText('Enter a title for the task.');
    await fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it("a successful add clears the screen's error", async () => {
    let listCalls = 0;
    mockIPC((cmd) => {
      if (cmd === 'list_tasks' && listCalls++ === 0) throw { kind: 'network', message: 'Todoist cannot be reached.' };
      return cmd === 'add_task'
        ? { id: 'n1', title: 'Buy milk', description: '', date: null, time: null }
        : cmd === 'list_tasks'
          ? [{ id: 'n1', title: 'Buy milk', description: '', date: null, time: null }]
          : undefined;
    });
    render(TasksWithToaster, { subFeature });
    await screen.findByText(/Todoist cannot be reached/);

    taskDialog.open();
    await screen.findByLabelText('Title');
    await fireEvent.input(titleField(), { target: { value: 'Buy milk' } });
    await fireEvent.click(add());

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('a new dialog starts without the last time error', async () => {
    backend();
    render(TasksWithToaster, { subFeature });
    await screen.findByText('Your Inbox is empty.');

    taskDialog.open();
    await screen.findByLabelText('Title');
    await fireEvent.input(dateField(), { target: { value: '2026-10-15' } });
    await fireEvent.input(timeField(), { target: { value: '25' } });
    await fireEvent.blur(timeField());
    await within(screen.getByRole('dialog')).findByText('Enter a time such as 09:30.');
    await fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    taskDialog.open();
    const dialog = await screen.findByRole('dialog');

    expect(within(dialog).queryByText('Enter a time such as 09:30.')).toBeNull();
  });

  it('closing an empty dialog shows no toast', async () => {
    backend();
    render(TasksWithToaster, { subFeature });
    await screen.findByText('Your Inbox is empty.');

    taskDialog.open();
    await screen.findByLabelText('Title');
    await fireEvent.keyDown(titleField(), { key: 'Escape' });

    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.queryByText('Task discarded')).toBeNull();
  });
});
