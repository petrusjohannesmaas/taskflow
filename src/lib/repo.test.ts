import { describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

// The config files live outside src/, so the paths are built by hand the way
// src/assets/brand/brand.test.ts does: Vite rewrites a `new URL('<asset>',
// import.meta.url)` into an asset URL, which readFileSync can't open.
const here = dirname(fileURLToPath(import.meta.url));
const read = (path: string) => readFileSync(resolve(here, path), 'utf8');

describe('repository', () => {
  it('keeps the font files out of everything it tracks', () => {
    const tracked = execFileSync('git', ['ls-files'], { encoding: 'utf8' }).split('\n');
    expect(tracked.filter((file) => /chomsky|made_outer|\.(otf|ttf|woff2?)$/i.test(file))).toEqual([]);
  });
});

describe('app identity', () => {
  const config = JSON.parse(read('../../src-tauri/tauri.conf.json'));

  it('calls the product Taskflow', () => {
    expect(config.productName).toBe('Taskflow');
  });

  it('titles the window Taskflow', () => {
    expect(config.app.windows.map((window: { title: string }) => window.title)).toEqual(['Taskflow']);
  });

  it('uses the identifier the data folder and the keyring follow', () => {
    expect(config.identifier).toBe('com.petrusjohannesmaas.taskflow');
  });

  it('titles the page Taskflow', () => {
    expect(read('../../index.html')).toMatch(/<title>Taskflow<\/title>/);
  });
});