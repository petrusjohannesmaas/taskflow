import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/svelte';
import { settings } from '../../lib/settings.svelte';
import { fakeStore } from '../../test/fake-store';
import Profile from './Profile.svelte';

let store: ReturnType<typeof fakeStore>;
let calls: { cmd: string; args: Record<string, unknown> }[];

// The commands the picture flow uses. The store answers its own commands, so
// these come through `others`.
function pictureCommands(extra: (cmd: string) => unknown = () => undefined) {
  return (cmd: string, args?: unknown) => {
    calls.push({ cmd, args: (args ?? {}) as Record<string, unknown> });
    if (cmd === 'plugin:dialog|open') return '/tmp/picture.png';
    if (cmd === 'prepare_profile_image_file') return { data: 'cHJlcGFyZWQ=', width: 800, height: 600 };
    if (cmd === 'set_profile_image') {
      return { original: '', thumb: 'dGh1bWI=', width: 800, height: 600, cropX: 0.125, cropY: 0, cropSize: 1 };
    }
    if (cmd === 'read_profile_thumb') return 'dGh1bWI=';
    return extra(cmd);
  };
}

const calledWith = (cmd: string) => calls.filter((call) => call.cmd === cmd);

const type = (testId: string, value: string) =>
  fireEvent.input(screen.getByTestId(testId), { target: { value } });

beforeEach(async () => {
  calls = [];
  store = fakeStore({}, pictureCommands());
  await settings.load();
});

describe('Profile', () => {
  it('saving the name and subtitle stores them', async () => {
    render(Profile);

    await type('profile-name', 'Sam');
    await type('profile-subtitle', 'Writer');
    await fireEvent.click(screen.getByTestId('profile-save'));

    await vi.waitFor(() =>
      expect(store.saves.at(-1)).toEqual({
        theme: 'dark',
        accent: 'blue',
        profile: { name: 'Sam', subtitle: 'Writer', photo: false },
      }),
    );
    expect(settings.profile).toEqual({ name: 'Sam', subtitle: 'Writer', photo: false });
  });

  it('picking an image shows the cropper and saves the picture', async () => {
    render(Profile);

    await fireEvent.click(screen.getByTestId('profile-choose-photo'));
    expect(await screen.findByTestId('image-cropper')).toBeTruthy();

    await fireEvent.click(screen.getByTestId('profile-save'));

    await vi.waitFor(() => expect(settings.profile.photo).toBe(true));
    expect(calledWith('set_profile_image').at(-1)?.args).toEqual({
      data: 'cHJlcGFyZWQ=',
      crop: { x: 0.125, y: 0, size: 1 },
    });
    // The picture replaces the cropper with its preview once it is saved.
    await vi.waitFor(() => expect(screen.getByTestId('profile-photo-preview')).toBeTruthy());
  });

  it('removing the picture clears it', async () => {
    store = fakeStore({ profile: { name: 'Sam', subtitle: 'Writer', photo: true } }, pictureCommands());
    await settings.load();
    render(Profile);

    await fireEvent.click(await screen.findByTestId('profile-remove-photo'));
    await fireEvent.click(screen.getByTestId('profile-save'));

    await vi.waitFor(() => expect(settings.profile).toEqual({ name: 'Sam', subtitle: 'Writer', photo: false }));
    expect(calledWith('remove_profile_image')).toHaveLength(1);
  });
});
