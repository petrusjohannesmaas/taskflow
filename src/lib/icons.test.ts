import { describe, expect, it } from 'vitest';
import { SHORTLIST, isKnownIcon, loadIcon } from './icons';

describe('icons', () => {
  it('resolves a Lucide name such as ice-cream-cone', async () => {
    expect(isKnownIcon('ice-cream-cone')).toBe(true);
    expect(await loadIcon('ice-cream-cone')).toBeTruthy();
  });

  it('rejects a name that is not an icon', async () => {
    expect(isKnownIcon('not-a-real-icon')).toBe(false);
    expect(await loadIcon('not-a-real-icon')).toBeNull();
  });

  it('rejects a name that could leave the icon folder', async () => {
    expect(isKnownIcon('../Icon')).toBe(false);
    expect(await loadIcon('../Icon')).toBeNull();
  });

  it('offers a shortlist of about forty icons, all real', () => {
    expect(SHORTLIST.length).toBeGreaterThanOrEqual(35);
    for (const name of SHORTLIST) expect(isKnownIcon(name), name).toBe(true);
  });
});
