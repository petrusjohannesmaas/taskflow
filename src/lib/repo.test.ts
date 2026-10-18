import { describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';

describe('repository', () => {
  it('keeps the font files out of everything it tracks', () => {
    const tracked = execFileSync('git', ['ls-files'], { encoding: 'utf8' }).split('\n');
    expect(tracked.filter((file) => /chomsky|made_outer|\.(otf|ttf|woff2?)$/i.test(file))).toEqual([]);
  });
});
