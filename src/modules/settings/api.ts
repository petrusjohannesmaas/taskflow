import { call } from '../../lib/platform';

export type KeyStatus = { saved: boolean };

export const todoistKeyStatus = () => call<KeyStatus>('todoist_key_status');
export const saveTodoistKey = (key: string) => call('save_todoist_key', { key });
export const removeTodoistKey = () => call('remove_todoist_key');
