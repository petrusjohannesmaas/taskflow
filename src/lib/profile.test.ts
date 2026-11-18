import { describe, expect, it } from 'vitest';
import { EMPTY_PROFILE, parseProfile } from './profile';

describe('parseProfile', () => {
  it('reads a saved profile', () => {
    expect(parseProfile({ name: 'Petrus', subtitle: 'Money diary', photo: true })).toEqual({
      name: 'Petrus',
      subtitle: 'Money diary',
      photo: true,
    });
  });

  it('falls back to an empty profile for anything else', () => {
    expect(parseProfile(null)).toEqual(EMPTY_PROFILE);
    expect(parseProfile({ name: 7, photo: 'yes' })).toEqual(EMPTY_PROFILE);
  });
});
