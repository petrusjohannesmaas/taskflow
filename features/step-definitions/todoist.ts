import { After, Before } from '@wdio/cucumber-framework';

// The Todoist account the @todoist scenarios run against. The key comes from
// .env.e2e, which wdio.conf.ts loads. Every task the scenarios create starts
// with this prefix, so the hooks can find and delete them.
export const TEST_PREFIX = '[test]';
const API = 'https://api.todoist.com/api/v1';

export type ApiTask = {
  id: string;
  content: string;
  description: string;
  due: { date: string; timezone?: string | null } | null;
};

async function request(path: string, init: RequestInit = {}): Promise<Response> {
  const key = process.env.TODOIST_API_KEY;
  if (!key) throw new Error('TODOIST_API_KEY is missing from .env.e2e');
  const response = await fetch(`${API}${path}`, {
    ...init,
    // A stalled call fails here, before the 30 s step timeout hides which call it was.
    signal: AbortSignal.timeout(15_000),
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', ...init.headers },
  });
  if (!response.ok) throw new Error(`Todoist ${init.method ?? 'GET'} ${path} answered ${response.status}`);
  return response;
}

async function pages<T>(path: string): Promise<T[]> {
  const items: T[] = [];
  let cursor = '';
  do {
    const joiner = path.includes('?') ? '&' : '?';
    const body = (await (await request(`${path}${cursor ? `${joiner}cursor=${cursor}` : ''}`)).json()) as {
      results: T[];
      next_cursor: string | null;
    };
    items.push(...body.results);
    cursor = body.next_cursor ?? '';
  } while (cursor);
  return items;
}

async function inboxId(): Promise<string> {
  const projects = await pages<{ id: string; inbox_project: boolean }>('/projects');
  const inbox = projects.find((p) => p.inbox_project);
  if (!inbox) throw new Error('The Todoist account has no Inbox project');
  return inbox.id;
}

export async function inboxTasks(): Promise<ApiTask[]> {
  return pages<ApiTask>(`/tasks?project_id=${await inboxId()}`);
}

export async function findInboxTask(title: string): Promise<ApiTask | undefined> {
  return (await inboxTasks()).find((task) => task.content === title);
}

// Creates a task straight through the API, with a due moment in this
// computer's time zone, the way the app's own tasks are shown.
export async function createInboxTask(title: string, description: string, date: string, time: string) {
  const due = new Date(`${date}T${time}:00`).toISOString().replace('.000Z', 'Z');
  await request('/tasks', {
    method: 'POST',
    body: JSON.stringify({ content: title, description, due_datetime: due }),
  });
}

export async function deleteTestTasks() {
  for (const task of await inboxTasks()) {
    if (task.content.startsWith(TEST_PREFIX)) await request(`/tasks/${task.id}`, { method: 'DELETE' });
  }
}

// What Todoist holds for a due moment, as local date and time. A due date that
// carries a time is a UTC moment, which becomes local time here.
export function localDue(due: ApiTask['due']): { date: string; time: string | null } | null {
  if (!due) return null;
  if (due.date.length === 10) return { date: due.date, time: null };
  const moment = /(Z|[+-]\d\d:\d\d)$/.test(due.date) ? new Date(due.date) : new Date(`${due.date}Z`);
  const two = (n: number) => String(n).padStart(2, '0');
  return {
    date: `${moment.getFullYear()}-${two(moment.getMonth() + 1)}-${two(moment.getDate())}`,
    time: `${two(moment.getHours())}:${two(moment.getMinutes())}`,
  };
}

// A failed earlier run may have left test tasks behind, and this run leaves
// none.
Before({ tags: '@todoist' }, deleteTestTasks);
After({ tags: '@todoist' }, deleteTestTasks);
