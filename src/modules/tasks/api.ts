import { call } from '../../lib/platform';

export type Task = {
  id: string;
  title: string;
  description: string;
  // Local time, as YYYY-MM-DD and HH:MM.
  date: string | null;
  time: string | null;
};

export type TaskInput = {
  title: string;
  description: string | null;
  date: string | null;
  time: string | null;
};

export const listTasks = () => call<Task[]>('list_tasks');
export const addTask = (input: TaskInput) => call<Task>('add_task', { input });
export const updateTask = (id: string, input: TaskInput) => call<Task>('update_task', { id, input });
export const completeTask = (id: string) => call('complete_task', { id });
export const deleteTask = (id: string) => call('delete_task', { id });
