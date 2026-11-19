// The owner's name and subtitle. They live in the settings store's `profile`
// key. The picture is the image files with the reserved image id zero, so no
// flag records it.

export type Profile = {
  name: string;
  subtitle: string;
};

export const EMPTY_PROFILE: Profile = { name: '', subtitle: '' };

/** A saved profile, or the empty one when the value is not what was stored. A leftover `photo` flag is ignored. */
export function parseProfile(value: unknown): Profile {
  if (!value || typeof value !== 'object') return { ...EMPTY_PROFILE };
  const saved = value as Record<string, unknown>;
  if (typeof saved.name !== 'string' || typeof saved.subtitle !== 'string') {
    return { ...EMPTY_PROFILE };
  }
  return { name: saved.name, subtitle: saved.subtitle };
}
