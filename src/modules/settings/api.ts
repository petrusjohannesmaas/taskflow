import type { Crop } from '../../lib/crop';
import { call } from '../../lib/platform';

export type KeyStatus = { saved: boolean };

export const todoistKeyStatus = () => call<KeyStatus>('todoist_key_status');
export const saveTodoistKey = (key: string) => call('save_todoist_key', { key });
export const removeTodoistKey = () => call('remove_todoist_key');

/** A picture scaled and encoded as JPEG, ready for the crop tool. */
export type PreparedImage = { data: string; width: number; height: number };

/** The kept original, the thumbnail and the crop they belong to. */
export type StoredImage = {
  original: string;
  thumb: string;
  width: number;
  height: number;
  cropX: number;
  cropY: number;
  cropSize: number;
};

export const prepareProfileImageFile = (path: string) =>
  call<PreparedImage>('prepare_profile_image_file', { path });
export const setProfileImage = (data: string, crop: Crop) => call<StoredImage>('set_profile_image', { data, crop });
export const readProfileThumb = () => call<string | null>('read_profile_thumb');
export const removeProfileImage = () => call('remove_profile_image');
