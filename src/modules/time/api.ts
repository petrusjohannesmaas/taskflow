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
  // For an update: leave the task's due value as it is. A title or description
  // edit sets it, so a recurring task keeps its recurrence.
  keep_due?: boolean;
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

// A timeblock as the list shows it. The date is YYYY-MM-DD and the times are
// HH:MM, as typed, with no time zone.
export type Timeblock = {
  id: number;
  client_id: number;
  client: string;
  activity_id: number;
  activity: string;
  date: string;
  start: string;
  end: string;
  description: string;
};

export type TimeblockInput = {
  client_id: number;
  activity_id: number;
  date: string;
  start: string;
  end: string;
  description: string;
};

// The timeblocks of the days from `from` to `to`, both included.
export const listTimeblocks = (from: string, to: string) => call<Timeblock[]>('list_timeblocks', { from, to });
export const addTimeblock = (input: TimeblockInput) => call<Timeblock>('add_timeblock', { input });
export const updateTimeblock = (id: number, input: TimeblockInput) => call<Timeblock>('update_timeblock', { id, input });
export const deleteTimeblock = (id: number) => call('delete_timeblock', { id });

// The live timer. `seconds` is the time it has run, and the screen counts on
// from it. `start` is the time of day the run began, on `date`.
export type TimerRun = {
  description: string;
  client_id: number;
  activity_id: number;
  date: string;
  start: string;
  paused: boolean;
  seconds: number;
};

// Today, and the timer when there is one.
export type TimerState = { today: string; timer: TimerRun | null };

export type TimerInput = { description: string; client_id: number; activity_id: number };

// `start` moves the run's own start, and is left alone when it is null.
export type TimerChange = TimerInput & { start?: string | null };

export const timerState = () => call<TimerState>('timer_state');
export const startTimer = (input: TimerInput) => call<TimerRun>('start_timer', { input });
export const pauseTimer = () => call<TimerRun>('pause_timer');
export const stopTimer = () => call<Timeblock[]>('stop_timer');
export const updateTimer = (update: TimerChange) => call<TimerRun>('update_timer', { update });

// One timeblock of a report, as the backend sends it.
export type ReportEntry = {
  date: string;
  start: string;
  end: string;
  activity: string;
  description: string;
};

// Tauri turns a Rust argument such as `client_id` into `clientId` on this side.
export const reportEntries = (clientId: number, from: string, to: string) =>
  call<ReportEntry[]>('report_entries', { clientId, from, to });
export const saveReportCsv = (clientId: number, from: string, to: string, contents: string) =>
  call<string>('save_report_csv', { clientId, from, to, contents });

// What the owner did with a routine block on one day.
export type RoutineState = 'open' | 'ticked' | 'crossed';
// The icon is a Lucide name. The description may be empty and holds at most 50
// characters.
export type RoutineItem = { id: number; title: string; icon: string; description: string; state: RoutineState };
// A slot holds at most this many blocks.
export const BLOCKS_PER_SLOT = 3;
export type RoutineSlot = { key: 'morning' | 'afternoon' | 'evening'; name: string; items: RoutineItem[] };

// One day of the checklist. `date` and `today` are YYYY-MM-DD. On a weekend
// there are no slots.
export type RoutineDay = { date: string; today: string; weekend: boolean; slots: RoutineSlot[] };

// With no date the backend answers for today.
export const routineDay = (date: string | null) => call<RoutineDay>('routine_day', { date });
export const setRoutineState = (itemId: number, date: string, state: RoutineState) =>
  call('set_routine_state', { itemId, date, state });

// Each change starts today and takes no date. The screen reloads the day after it.
export const addRoutineItem = (slot: string, title: string, icon: string, description: string) =>
  call('add_routine_item', { slot, title, icon, description });
export const editRoutineItem = (id: number, title: string, icon: string, description: string) =>
  call('edit_routine_item', { id, title, icon, description });
export const removeRoutineItem = (id: number) => call('remove_routine_item', { id });
