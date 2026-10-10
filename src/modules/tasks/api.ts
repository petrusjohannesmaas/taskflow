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

// A client or an activity, with how many timeblocks use it.
export type Client = { id: number; name: string; timeblocks: number };
export type Activity = { id: number; name: string; timeblocks: number };

export const listClients = () => call<Client[]>('list_clients');
export const addClient = (name: string) => call<Client>('add_client', { name });
export const deleteClient = (id: number) => call('delete_client', { id });
export const listActivities = () => call<Activity[]>('list_activities');
export const addActivity = (name: string) => call<Activity>('add_activity', { name });
export const deleteActivity = (id: number) => call('delete_activity', { id });
