import { After, Given } from '@wdio/cucumber-framework';
import { copyFileSync, mkdirSync, rmSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { backend, SIDEBAR } from './helpers';
import { appIsClosed, expectingExit, launchApp } from './app';

const FIXTURE = resolve('features/fixtures/time-v3.db');

type Id = { id: number };

// The app keeps its database here in an end-to-end build. See paths.rs.
const dataFolder = () => join(process.env.TASKFLOW_E2E_DIR!, 'data');

const databasePath = () => join(dataFolder(), 'taskflow.db');

// Starts the app on a copy of the made-up database, the way restartApp does:
// the app is closed, the file is put in place, and the app is launched again
// against the same temporary folder. The copy is the app's, so a scenario cannot
// change the committed file.
Given('the app starts on the made-up database', { timeout: 120_000 }, async () => {
  await expectingExit(() =>
    browser.execute(() => {
      void (window as unknown as { __TAURI__: { app: { exit: (code: number) => Promise<void> } } }).__TAURI__.app.exit(0);
    }),
  );

  mkdirSync(dirname(databasePath()), { recursive: true });
  rmSync(databasePath(), { force: true });
  copyFileSync(FIXTURE, databasePath());

  await launchApp();
  await $(SIDEBAR).waitForDisplayed({ timeout: 20_000 });
});

// The fixture's rows are shared, so a scenario that reads them must leave them
// for the next one. Deleting a client takes its timeblocks with it.
After({ tags: '@made-up-database' }, async () => {
  if (await appIsClosed()) return;
  try {
    await backend('e2e_reset_routines');
    for (const client of await backend<Id[]>('list_clients')) await backend('delete_client', { id: client.id });
    for (const activity of await backend<Id[]>('list_activities')) await backend('delete_activity', { id: activity.id });
  } catch {
    // The app was already closing, so the folder goes with the run.
  }
});