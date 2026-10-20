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
  const headers = { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', ...init.headers };
  const pause = () => new Promise((resolve) => setTimeout(resolve, 1_000));

  // One retry covers a dropped connection or a rate-limit answer. The real API
  // is the only backend these scenarios use, and a single lost request would
  // otherwise fail a scenario for a reason the app cannot fix.
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const response = await fetch(`${API}${path}`, {
        ...init,
        // A stalled call fails here, before the 30 s step timeout hides which call it was.
        signal: AbortSignal.timeout(15_000),
        headers,
      });
      if (response.ok) return response;
      if (attempt === 0 && (response.status === 429 || response.status >= 500)) {
        await pause();
        continue;
      }
      throw new Error(`Todoist ${init.method ?? 'GET'} ${path} answered ${response.status}`);
    } catch (error) {
      if (attempt === 0) {
        await pause();
        continue;
      }
      throw error;
    }
  }
  throw new Error(`Todoist ${init.method ?? 'GET'} ${path} failed`);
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
// computer's time zone, the way the app's own tasks are shown. With no date the
// task has no due value.
export async function createInboxTask(title: string, description: string, date: string | null, time = '') {
  const body: Record<string, string> = { content: title, description };
  if (date && time) body.due_datetime = new Date(`${date}T${time}:00`).toISOString().replace('.000Z', 'Z');
  else if (date) body.due_date = date;
  await request('/tasks', {
    method: 'POST',
    body: JSON.stringify(body),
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
